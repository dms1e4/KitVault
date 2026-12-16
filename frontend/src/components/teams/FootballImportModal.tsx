import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Download, Flag, Search, Shield, Users } from 'lucide-react';
import type { FootballImportResult, FootballLeagueCandidate, FootballTeamCandidate } from '@kitvault/shared';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { api, apiErrorMessage } from '@/lib/api';
import { useSettings } from '@/lib/queries';
import { t } from '@/i18n/it';

type Mode = 'search' | 'league';

type ImportSource = { type: 'search'; query: string } | { type: 'league'; leagueId: number; season: number };

function TeamResultRow({
  team,
  checked,
  onChange,
}: {
  team: FootballTeamCandidate;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const details = [team.country, team.code, team.national ? t('teams.national') : null].filter(Boolean).join(' · ');
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface/50 px-3 py-2.5 transition hover:border-accent/30">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-line text-accent accent-[rgb(var(--c-accent))]"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-ink">{team.name}</span>
        {details ? <span className="mt-0.5 block truncate text-[11px] text-muted">{details}</span> : null}
        <span className="mt-1 flex flex-wrap gap-1.5">
          {team.linked ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent">
              <Check className="h-3 w-3" /> {t('teams.importLinked')}
            </span>
          ) : team.existingTeamId ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2 py-0.5 text-[10px] font-medium text-warning">
              <Users className="h-3 w-3" /> {t('teams.importExisting')}
            </span>
          ) : null}
          {team.national ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-info/10 px-2 py-0.5 text-[10px] font-medium text-info">
              <Flag className="h-3 w-3" /> {t('teams.national')}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-line/40 px-2 py-0.5 text-[10px] font-medium text-muted">
              <Shield className="h-3 w-3" /> {t('teams.clubs')}
            </span>
          )}
          {team.logoAvailable ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft/70 px-2 py-0.5 text-[10px] font-medium text-accent">
              <Download className="h-3 w-3" /> {t('teams.importLogoAvailable')}
            </span>
          ) : null}
        </span>
      </span>
    </label>
  );
}

export function FootballImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const settings = useSettings();
  const configured = Boolean(settings.data?.settings.apiFootballConfigured);

  const [mode, setMode] = useState<Mode>('search');
  const [teamQuery, setTeamQuery] = useState('');
  const [leagueQuery, setLeagueQuery] = useState('');
  const [teams, setTeams] = useState<FootballTeamCandidate[]>([]);
  const [source, setSource] = useState<ImportSource | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [leagues, setLeagues] = useState<FootballLeagueCandidate[]>([]);
  const [leagueId, setLeagueId] = useState('');
  const [season, setSeason] = useState('');
  const [leaguesSearched, setLeaguesSearched] = useState(false);
  const [teamsSearched, setTeamsSearched] = useState(false);
  const [searchingTeams, setSearchingTeams] = useState(false);
  const [searchingLeagues, setSearchingLeagues] = useState(false);
  const [loadingLeagueTeams, setLoadingLeagueTeams] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FootballImportResult | null>(null);

  useEffect(() => {
    if (open) return;
    setMode('search');
    setTeamQuery('');
    setLeagueQuery('');
    setTeams([]);
    setSource(null);
    setSelected(new Set());
    setLeagues([]);
    setLeagueId('');
    setSeason('');
    setLeaguesSearched(false);
    setTeamsSearched(false);
    setSearchingTeams(false);
    setSearchingLeagues(false);
    setLoadingLeagueTeams(false);
    setImporting(false);
    setError(null);
    setResult(null);
  }, [open]);

  const activeLeague = useMemo(
    () => leagues.find((league) => league.externalId === leagueId) ?? null,
    [leagues, leagueId],
  );

  const resetResults = () => {
    setTeams([]);
    setSource(null);
    setSelected(new Set());
    setTeamsSearched(false);
    setError(null);
    setResult(null);
  };

  const changeMode = (next: Mode) => {
    setMode(next);
    resetResults();
  };

  const applyTeams = (items: FootballTeamCandidate[], nextSource: ImportSource) => {
    setTeams(items);
    setSource(nextSource);
    setSelected(new Set());
    setTeamsSearched(true);
    setResult(null);
    setError(null);
  };

  const searchTeams = async () => {
    const query = teamQuery.trim();
    if (query.length < 3) {
      setError(t('teams.importMinQuery'));
      return;
    }
    setSearchingTeams(true);
    setError(null);
    setResult(null);
    setTeams([]);
    setSource(null);
    setSelected(new Set());
    setTeamsSearched(false);
    try {
      const response = await api<{ items: FootballTeamCandidate[] }>(
        `/meta/football/teams/search?q=${encodeURIComponent(query)}`,
      );
      applyTeams(response.items, { type: 'search', query });
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSearchingTeams(false);
    }
  };

  const searchLeagues = async () => {
    const query = leagueQuery.trim();
    if (query.length < 3) {
      setError(t('teams.importMinQuery'));
      return;
    }
    setSearchingLeagues(true);
    setError(null);
    setResult(null);
    setTeams([]);
    setSource(null);
    setSelected(new Set());
    setTeamsSearched(false);
    try {
      const response = await api<{ items: FootballLeagueCandidate[] }>(
        `/meta/football/leagues/search?q=${encodeURIComponent(query)}`,
      );
      setLeagues(response.items);
      setLeaguesSearched(true);
      const first = response.items[0] ?? null;
      setLeagueId(first?.externalId ?? '');
      setSeason(first?.seasons[0] ? String(first.seasons[0]) : '');
    } catch (err) {
      setLeagues([]);
      setLeaguesSearched(true);
      setError(apiErrorMessage(err));
    } finally {
      setSearchingLeagues(false);
    }
  };

  const selectLeague = (value: string) => {
    setLeagueId(value);
    const league = leagues.find((item) => item.externalId === value) ?? null;
    setSeason(league?.seasons[0] ? String(league.seasons[0]) : '');
    setTeams([]);
    setSource(null);
    setSelected(new Set());
    setTeamsSearched(false);
    setResult(null);
    setError(null);
  };

  const loadLeagueTeams = async () => {
    const numericLeague = Number(leagueId);
    const numericSeason = Number(season);
    if (
      !Number.isInteger(numericLeague) ||
      numericLeague <= 0 ||
      !Number.isInteger(numericSeason) ||
      numericSeason <= 0
    ) {
      return;
    }
    setLoadingLeagueTeams(true);
    setError(null);
    setResult(null);
    try {
      const response = await api<{ items: FootballTeamCandidate[] }>(
        `/meta/football/teams?leagueId=${numericLeague}&season=${numericSeason}`,
      );
      applyTeams(response.items, { type: 'league', leagueId: numericLeague, season: numericSeason });
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoadingLeagueTeams(false);
    }
  };

  const toggleTeam = (externalId: string, checked: boolean) => {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(externalId);
      else next.delete(externalId);
      return next;
    });
  };

  const allSelected = teams.length > 0 && teams.every((team) => selected.has(team.externalId));

  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(teams.map((team) => team.externalId)));
  };

  const runImport = async () => {
    if (!source || selected.size === 0) return;
    setImporting(true);
    setError(null);
    try {
      const response = await api<FootballImportResult>('/meta/football/import', {
        method: 'POST',
        body: { source, externalIds: [...selected] },
      });
      setResult(response);
      setSelected(new Set());
      await queryClient.invalidateQueries();
      toast.toast(
        t('teams.importDone', {
          imported: response.imported,
          updated: response.updated,
          skipped: response.skipped,
        }),
        response.warnings.length > 0 ? 'warning' : 'success',
      );
    } catch (err) {
      const message = apiErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setImporting(false);
    }
  };

  const openSettings = () => {
    onClose();
    navigate('/impostazioni');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('teams.importTitle')}
      description={t('teams.importHint')}
      size="lg"
      footer={
        <Button variant="secondary" onClick={onClose}>
          {t('common.close')}
        </Button>
      }
    >
      {settings.isLoading ? (
        <p className="text-sm text-muted">{t('common.loading')}</p>
      ) : !configured ? (
        <div className="rounded-xl border border-accent/20 bg-accent-soft/40 p-4">
          <p className="text-sm leading-6 text-ink">{t('teams.importNotConfigured')}</p>
          <Button className="mt-3" onClick={openSettings} icon={<Search className="h-4 w-4" />}>
            {t('teams.importOpenSettings')}
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <SegmentedControl
            ariaLabel={t('teams.importMode')}
            value={mode}
            onChange={(next) => changeMode(next as Mode)}
            options={[
              { value: 'search', label: t('teams.importSearchTab') },
              { value: 'league', label: t('teams.importLeagueTab') },
            ]}
          />

          {mode === 'search' ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <Field label={t('teams.importTeamQuery')} htmlFor="football-team-query" className="flex-1">
                <Input
                  id="football-team-query"
                  value={teamQuery}
                  onChange={(event) => setTeamQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      void searchTeams();
                    }
                  }}
                  placeholder="Es. Napoli"
                  maxLength={80}
                />
              </Field>
              <Button
                onClick={() => void searchTeams()}
                loading={searchingTeams}
                disabled={teamQuery.trim().length < 3}
                icon={<Search className="h-4 w-4" />}
              >
                {t('teams.importSearchTeam')}
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <Field label={t('teams.importLeagueQuery')} htmlFor="football-league-query" className="flex-1">
                  <Input
                    id="football-league-query"
                    value={leagueQuery}
                    onChange={(event) => setLeagueQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        void searchLeagues();
                      }
                    }}
                    placeholder="Es. Serie A"
                    maxLength={80}
                  />
                </Field>
                <Button
                  variant="secondary"
                  onClick={() => void searchLeagues()}
                  loading={searchingLeagues}
                  disabled={leagueQuery.trim().length < 3}
                  icon={<Search className="h-4 w-4" />}
                >
                  {t('teams.importSearchLeague')}
                </Button>
              </div>

              {leaguesSearched && leagues.length === 0 && !error ? (
                <p className="text-xs text-muted">{t('teams.importNoLeagues')}</p>
              ) : null}

              {leagues.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t('teams.importLeague')} htmlFor="football-league">
                    <Select
                      id="football-league"
                      value={leagueId}
                      onChange={(event) => selectLeague(event.target.value)}
                    >
                      <option value="">{t('teams.importLeaguePlaceholder')}</option>
                      {leagues.map((league) => (
                        <option key={league.externalId} value={league.externalId}>
                          {league.name}
                          {league.country ? ` — ${league.country}` : ''}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label={t('teams.importSeason')} htmlFor="football-season">
                    {activeLeague && activeLeague.seasons.length > 0 ? (
                      <Select id="football-season" value={season} onChange={(event) => setSeason(event.target.value)}>
                        {activeLeague.seasons.map((year) => (
                          <option key={year} value={year}>
                            {year}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Input
                        id="football-season"
                        type="number"
                        min={1900}
                        max={2200}
                        value={season}
                        onChange={(event) => setSeason(event.target.value)}
                        placeholder="Es. 2024"
                      />
                    )}
                  </Field>
                </div>
              ) : null}

              {leagues.length > 0 ? (
                <Button
                  variant="secondary"
                  onClick={() => void loadLeagueTeams()}
                  loading={loadingLeagueTeams}
                  disabled={!leagueId || !season}
                  icon={<Users className="h-4 w-4" />}
                >
                  {t('teams.importLoadTeams')}
                </Button>
              ) : (
                <p className="text-xs text-muted">{t('teams.importNoLeague')}</p>
              )}
            </div>
          )}

          {error ? (
            <div
              className="rounded-xl border border-danger/25 bg-danger/5 px-3 py-2.5 text-xs leading-5 text-danger"
              role="alert"
            >
              {error}
            </div>
          ) : null}

          {result ? (
            <div className="rounded-xl border border-accent/25 bg-accent-soft/40 px-3 py-2.5 text-xs leading-5 text-ink">
              <p className="font-medium text-accent">
                {t('teams.importDone', {
                  imported: result.imported,
                  updated: result.updated,
                  skipped: result.skipped,
                })}
              </p>
              {result.warnings.length > 0 ? (
                <div className="mt-2">
                  <p className="font-medium text-warning">{t('teams.importWarnings')}</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-muted">
                    {result.warnings.map((warning, index) => (
                      <li key={`${warning.name}-${index}`}>
                        <span className="font-medium text-ink">{warning.name}</span>: {warning.message}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}

          {teams.length > 0 ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-ink">{t('teams.importSelected', { count: selected.size })}</p>
                <button type="button" onClick={toggleAll} className="text-[11px] font-medium text-accent">
                  {allSelected ? t('teams.importDeselectAll') : t('teams.importSelectAll')}
                </button>
              </div>
              <div className="max-h-[38vh] space-y-2 overflow-y-auto pr-1">
                {teams.map((team) => (
                  <TeamResultRow
                    key={team.externalId}
                    team={team}
                    checked={selected.has(team.externalId)}
                    onChange={(checked) => toggleTeam(team.externalId, checked)}
                  />
                ))}
              </div>
              <Button
                onClick={() => void runImport()}
                loading={importing}
                disabled={selected.size === 0}
                icon={<Download className="h-4 w-4" />}
              >
                {t('teams.importAction')}
              </Button>
            </div>
          ) : teamsSearched && !searchingTeams && !loadingLeagueTeams && !error && !result ? (
            <p className="rounded-xl border border-line bg-surface/60 px-3 py-3 text-xs text-muted">
              {t('teams.importNoResults')}
            </p>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
