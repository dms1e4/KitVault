import type { AppSettings } from '@kitvault/shared';
import type { AppConfig } from '../config.js';
import type { Db } from '../db/index.js';
import { nowIso } from '../lib/utils.js';

const DEFAULTS = (config: AppConfig): AppSettings => ({
  publicBaseUrl: null,
  keepOriginals: config.keepOriginalsDefault,
  maxUploadMb: config.maxUploadMb,
  labelPreset: '3x8',
  collectionTitle: 'La mia collezione',
  apiFootballConfigured: false,
});

export type SettingsUpdate = Partial<AppSettings> & { apiFootballKey?: string | null };

function readRaw(db: Db): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

export function getSettings(db: Db, config: AppConfig): AppSettings {
  const raw = readRaw(db);
  const defaults = DEFAULTS(config);
  const preset = raw.labelPreset;
  return {
    publicBaseUrl: raw.publicBaseUrl?.trim() || null,
    keepOriginals: raw.keepOriginals ? raw.keepOriginals === 'true' : defaults.keepOriginals,
    maxUploadMb: raw.maxUploadMb ? Number(raw.maxUploadMb) || defaults.maxUploadMb : defaults.maxUploadMb,
    labelPreset:
      preset === '2x4' || preset === '3x8' || preset === '2x6' || preset === '4x10' ? preset : defaults.labelPreset,
    collectionTitle: raw.collectionTitle?.trim() || defaults.collectionTitle,
    apiFootballConfigured: Boolean(raw.apiFootballKey?.trim()),
  };
}

export function getApiFootballKey(db: Db): string | null {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'apiFootballKey'").get() as
    { value: string } | undefined;
  return row?.value.trim() || null;
}

export function updateSettings(db: Db, patch: SettingsUpdate, config: AppConfig): AppSettings {
  const now = nowIso();
  const upsert = db.prepare(
    'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
  );
  db.transaction(() => {
    if (patch.publicBaseUrl !== undefined) upsert.run('publicBaseUrl', patch.publicBaseUrl ?? '', now);
    if (patch.keepOriginals !== undefined) upsert.run('keepOriginals', String(patch.keepOriginals), now);
    if (patch.maxUploadMb !== undefined) upsert.run('maxUploadMb', String(patch.maxUploadMb), now);
    if (patch.labelPreset !== undefined) upsert.run('labelPreset', patch.labelPreset, now);
    if (patch.collectionTitle !== undefined) upsert.run('collectionTitle', patch.collectionTitle, now);
    if (patch.apiFootballKey !== undefined) {
      if (patch.apiFootballKey === null) {
        db.prepare("DELETE FROM settings WHERE key = 'apiFootballKey'").run();
      } else {
        upsert.run('apiFootballKey', patch.apiFootballKey, now);
      }
    }
  })();
  return getSettings(db, config);
}

export function resolveBaseUrl(
  settings: AppSettings,
  request: { protocol: string; headers: Record<string, unknown> },
): string {
  if (settings.publicBaseUrl) return settings.publicBaseUrl.replace(/\/+$/, '');
  const proto = (request.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim() || request.protocol;
  const host =
    (request.headers['x-forwarded-host'] as string | undefined) ||
    (request.headers.host as string | undefined) ||
    'localhost';
  return `${proto}://${host}`;
}
