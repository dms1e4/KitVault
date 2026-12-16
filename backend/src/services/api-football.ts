import type { AppConfig } from '../config.js';
import { normalizeExternalBaseUrl } from '../lib/endpoint-url.js';
import { AppError } from '../lib/errors.js';

export interface ApiFootballTeamData {
  externalId: string;
  name: string;
  country: string | null;
  code: string | null;
  national: boolean;
  logoUrl: string | null;
}

export interface ApiFootballLeagueData {
  externalId: string;
  name: string;
  country: string | null;
  seasons: number[];
}

export interface ApiFootballAccount {
  plan: string | null;
  requestsCurrent: number | null;
  requestsLimitDay: number | null;
  subscriptionEnd: string | null;
}

type FootballConfig = Pick<AppConfig, 'env' | 'apiFootballBaseUrl' | 'apiFootballMediaBaseUrl'>;

const REQUEST_TIMEOUT_MS = 15_000;
const LOGO_TIMEOUT_MS = 10_000;
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
}

function asNumber(value: unknown): number | null {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

function extractErrors(errors: unknown): string[] {
  if (!errors) return [];
  if (Array.isArray(errors)) return errors.map((item) => String(item).trim()).filter(Boolean);
  if (typeof errors === 'string') return errors.trim() ? [errors.trim()] : [];
  const record = asRecord(errors);
  if (!record) return [];
  return Object.entries(record).flatMap(([key, value]) => {
    const values = Array.isArray(value) ? value : [value];
    return values
      .map((item) => String(item ?? '').trim())
      .filter(Boolean)
      .map((item) => `${key}: ${item}`);
  });
}

function classifyProviderError(messages: string[], httpStatus?: number): AppError {
  const text = messages.join('; ') || `HTTP ${httpStatus ?? 'errore'}`;
  const lower = text.toLowerCase();
  const detail = text.length > 300 ? `${text.slice(0, 297)}...` : text;
  if (
    httpStatus === 429 ||
    lower.includes('rate limit') ||
    lower.includes('ratelimit') ||
    lower.includes('too many requests')
  ) {
    return new AppError(429, 'api_football_rate_limit', `Limite richieste API-Football raggiunto: ${detail}`);
  }
  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    lower.includes('token') ||
    lower.includes('api key') ||
    lower.includes('apikey') ||
    lower.includes('invalid key') ||
    lower.includes('forbidden') ||
    lower.includes('suspended')
  ) {
    return new AppError(400, 'api_football_auth', `Chiave API-Football non valida o non autorizzata: ${detail}`);
  }
  if (lower.includes('plan') || lower.includes('season') || lower.includes('subscription')) {
    return new AppError(400, 'api_football_plan', `Richiesta non consentita dal piano API-Football: ${detail}`);
  }
  return new AppError(502, 'api_football_error', `Errore API-Football: ${detail}`);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  onTimeout?: () => AppError,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, redirect: 'error' });
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      throw (
        onTimeout?.() ??
        new AppError(502, 'api_football_timeout', 'API-Football non ha risposto in tempo. Riprova tra poco.')
      );
    }
    throw new AppError(
      502,
      'api_football_unreachable',
      'Impossibile contattare API-Football. Verifica la connessione a Internet del server.',
    );
  } finally {
    clearTimeout(timer);
  }
}

async function providerRequest(config: FootballConfig, apiKey: string, path: string): Promise<Record<string, unknown>> {
  const baseUrl = normalizeExternalBaseUrl(config.apiFootballBaseUrl, config.env, 'API_FOOTBALL_BASE_URL');
  const response = await fetchWithTimeout(
    `${baseUrl}${path}`,
    {
      headers: {
        'x-apisports-key': apiKey,
        Accept: 'application/json',
      },
    },
    REQUEST_TIMEOUT_MS,
  );
  if (response.status === 204) return { errors: [], response: [] };
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  const record = asRecord(payload);
  const errors = extractErrors(record?.errors);
  if (!response.ok || errors.length > 0) {
    throw classifyProviderError(
      errors.length > 0 ? errors : [`HTTP ${response.status}`],
      response.ok ? undefined : response.status,
    );
  }
  if (!record) {
    throw new AppError(502, 'api_football_invalid_response', 'Risposta API-Football non valida.');
  }
  return record;
}

function allowedLogoUrl(config: FootballConfig, rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const candidate = new URL(rawUrl);
    const media = new URL(
      normalizeExternalBaseUrl(config.apiFootballMediaBaseUrl, config.env, 'API_FOOTBALL_MEDIA_BASE_URL'),
    );
    if (candidate.username || candidate.password) return null;
    if (candidate.protocol !== media.protocol) return null;
    if (candidate.origin !== media.origin) return null;
    return candidate.href;
  } catch {
    return null;
  }
}

function mapTeamEntry(config: FootballConfig, entry: unknown): ApiFootballTeamData | null {
  const wrapper = asRecord(entry);
  const team = asRecord(wrapper?.team);
  if (!team) return null;
  const externalId = asNumber(team.id);
  const name = asString(team.name);
  if (!externalId || externalId <= 0 || !name) return null;
  return {
    externalId: String(externalId),
    name: name.slice(0, 120),
    country: asString(team.country),
    code: asString(team.code),
    national: team.national === true,
    logoUrl: allowedLogoUrl(config, asString(team.logo)),
  };
}

function parseTeamsResponse(config: FootballConfig, payload: Record<string, unknown>): ApiFootballTeamData[] {
  if (!Array.isArray(payload.response)) {
    throw new AppError(502, 'api_football_invalid_response', 'Risposta squadre API-Football non valida.');
  }
  const seen = new Set<string>();
  const teams: ApiFootballTeamData[] = [];
  for (const entry of payload.response) {
    const team = mapTeamEntry(config, entry);
    if (!team || seen.has(team.externalId)) continue;
    seen.add(team.externalId);
    teams.push(team);
  }
  return teams;
}

export async function testApiFootballConnection(config: FootballConfig, apiKey: string): Promise<ApiFootballAccount> {
  const payload = await providerRequest(config, apiKey, '/status');
  const response = asRecord(payload.response);
  if (!response) {
    throw new AppError(502, 'api_football_invalid_response', 'Risposta stato API-Football non valida.');
  }
  const subscription = asRecord(response.subscription);
  const requests = asRecord(response.requests);
  return {
    plan: asString(subscription?.plan),
    requestsCurrent: asNumber(requests?.current),
    requestsLimitDay: asNumber(requests?.limit_day),
    subscriptionEnd: asString(subscription?.end),
  };
}

export async function searchApiFootballTeams(
  config: FootballConfig,
  apiKey: string,
  query: string,
): Promise<ApiFootballTeamData[]> {
  const params = new URLSearchParams({ search: query.trim() });
  const payload = await providerRequest(config, apiKey, `/teams?${params.toString()}`);
  return parseTeamsResponse(config, payload);
}

export async function getApiFootballTeamsByLeague(
  config: FootballConfig,
  apiKey: string,
  leagueId: number,
  season: number,
): Promise<ApiFootballTeamData[]> {
  const params = new URLSearchParams({ league: String(leagueId), season: String(season) });
  const payload = await providerRequest(config, apiKey, `/teams?${params.toString()}`);
  return parseTeamsResponse(config, payload);
}

export async function searchApiFootballLeagues(
  config: FootballConfig,
  apiKey: string,
  query: string,
): Promise<ApiFootballLeagueData[]> {
  const params = new URLSearchParams({ search: query.trim() });
  const payload = await providerRequest(config, apiKey, `/leagues?${params.toString()}`);
  if (!Array.isArray(payload.response)) {
    throw new AppError(502, 'api_football_invalid_response', 'Risposta campionati API-Football non valida.');
  }
  const leagues: ApiFootballLeagueData[] = [];
  const seen = new Set<string>();
  for (const entry of payload.response) {
    const wrapper = asRecord(entry);
    const league = asRecord(wrapper?.league);
    const extId = asNumber(league?.id);
    const name = asString(league?.name);
    if (!extId || extId <= 0 || !name || seen.has(String(extId))) continue;
    const seasons = Array.isArray(wrapper?.seasons)
      ? wrapper.seasons
          .map((season) => asNumber(asRecord(season)?.year))
          .filter((year): year is number => year !== null && Number.isInteger(year))
      : [];
    const uniqueSeasons = [...new Set(seasons)].sort((a, b) => b - a);
    seen.add(String(extId));
    leagues.push({
      externalId: String(extId),
      name,
      country: asString(asRecord(wrapper?.country)?.name),
      seasons: uniqueSeasons,
    });
  }
  return leagues;
}

export async function downloadApiFootballLogo(config: FootballConfig, logoUrl: string): Promise<Buffer> {
  normalizeExternalBaseUrl(config.apiFootballMediaBaseUrl, config.env, 'API_FOOTBALL_MEDIA_BASE_URL');
  const safeUrl = allowedLogoUrl(config, logoUrl);
  if (!safeUrl) {
    throw new AppError(502, 'api_football_logo', 'URL logo API-Football non consentito.');
  }
  const response = await fetchWithTimeout(
    safeUrl,
    { headers: { Accept: 'image/png,image/jpeg,image/webp' } },
    LOGO_TIMEOUT_MS,
    () => new AppError(502, 'api_football_logo', 'Timeout durante il download del logo API-Football.'),
  );
  if (!response.ok) {
    throw new AppError(502, 'api_football_logo', `Download logo API-Football non riuscito (HTTP ${response.status}).`);
  }
  const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
  if (!contentType.startsWith('image/') || contentType.includes('svg')) {
    throw new AppError(502, 'api_football_logo', 'Il logo API-Football non è un formato immagine supportato.');
  }
  const declaredSize = Number(response.headers.get('content-length') ?? 0);
  if (Number.isFinite(declaredSize) && declaredSize > MAX_LOGO_BYTES) {
    throw new AppError(502, 'api_football_logo', 'Logo API-Football troppo grande.');
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length === 0 || buffer.length > MAX_LOGO_BYTES) {
    throw new AppError(502, 'api_football_logo', 'Logo API-Football vuoto o troppo grande.');
  }
  return buffer;
}
