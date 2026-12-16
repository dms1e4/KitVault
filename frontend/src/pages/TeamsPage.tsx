import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag, Pencil, Plus, Search, Shield, Star, Users, Download } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button, IconButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, PageSkeleton } from '@/components/ui/Feedback';
import { Checkbox, Field, Input, SearchInput } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { FootballImportModal } from '@/components/teams/FootballImportModal';
import { useDocumentTitle, useTeams, type TeamListItem } from '@/lib/queries';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/Toast';
import { useQueryClient } from '@tanstack/react-query';
import { cn, formatNumber, initials } from '@/lib/utils';
import { t } from '@/i18n/it';

function TeamLogo({ name, logoUrl, className }: { name: string; logoUrl: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [logoUrl]);
  if (logoUrl && !failed) {
    return (
      <img
        src={logoUrl}
        alt=""
        className={cn('h-12 w-12 shrink-0 object-contain', className)}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span
      className={cn(
        'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-soft to-surface font-display text-sm font-bold text-accent ring-1 ring-accent/10',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

export default function TeamsPage() {
  useDocumentTitle(t('teams.title'));
  const teams = useTeams();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'clubs' | 'national'>('all');
  const [renaming, setRenaming] = useState<TeamListItem | null>(null);
  const [name, setName] = useState('');
  const [renameLogoFile, setRenameLogoFile] = useState<File | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createLogoFile, setCreateLogoFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const items = useMemo(() => {
    return (teams.data?.items ?? [])
      .filter((team) => team.name.toLowerCase().includes(search.trim().toLowerCase()))
      .filter((team) => {
        if (filter === 'national') return team.national > 0;
        if (filter === 'clubs') return team.national === 0;
        return true;
      })
      .sort((a, b) => b.shirtCount - a.shirtCount || a.name.localeCompare(b.name, 'it'));
  }, [teams.data, search, filter]);

  if (teams.isLoading) return <PageSkeleton />;
  if (teams.isError)
    return <ErrorState message={(teams.error as Error | null)?.message} onRetry={() => void teams.refetch()} />;

  const uploadLogo = async (teamId: number, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api<{ logoUrl: string }>(`/meta/teams/${teamId}/logo`, { method: 'POST', formData });
  };

  const openCreate = () => {
    setCreateName('');
    setCreateLogoFile(null);
    setCreateOpen(true);
  };

  const createNewTeam = async () => {
    const trimmed = createName.trim();
    if (!trimmed) return;
    setCreating(true);
    try {
      const created = await api<{ team: TeamListItem }>('/meta/teams', {
        method: 'POST',
        body: { name: trimmed },
      });
      if (createLogoFile) {
        try {
          await uploadLogo(created.team.id, createLogoFile);
        } catch (error) {
          toast.error(`Squadra creata, logo non caricato: ${(error as Error).message}`);
        }
      }
      await queryClient.invalidateQueries();
      toast.success(t('teams.created'));
      setCreateOpen(false);
      setCreateName('');
      setCreateLogoFile(null);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const openRename = (team: TeamListItem) => {
    setRenaming(team);
    setName(team.name);
    setRenameLogoFile(null);
    setRemoveLogo(false);
  };

  const rename = async () => {
    if (!renaming || !name.trim()) return;
    setSaving(true);
    try {
      await api(`/meta/teams/${renaming.id}`, { method: 'PATCH', body: { name: name.trim() } });
      if (renameLogoFile) {
        await uploadLogo(renaming.id, renameLogoFile);
      } else if (removeLogo && renaming.logoUrl) {
        await api(`/meta/teams/${renaming.id}/logo`, { method: 'DELETE' });
      }
      await queryClient.invalidateQueries();
      toast.success(t('teams.updated'));
      setRenaming(null);
      setRenameLogoFile(null);
      setRemoveLogo(false);
    } catch (error) {
      await queryClient.invalidateQueries();
      toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        title={t('teams.title')}
        subtitle={t('teams.subtitle')}
        actions={
          <>
            <Button variant="secondary" onClick={() => setImportOpen(true)} icon={<Download className="h-4 w-4" />}>
              {t('teams.importButton')}
            </Button>
            <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
              {t('teams.add')}
            </Button>
          </>
        }
      />

      {teams.data?.items.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title={t('teams.emptyTitle')}
          description={t('teams.emptyText')}
        />
      ) : (
        <>
          <div className="card mb-5 flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
            <SearchInput value={search} onChange={setSearch} placeholder={t('teams.search')} className="flex-1" />
            <SegmentedControl
              ariaLabel="Filtra squadre"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: t('teams.all') },
                { value: 'clubs', label: t('teams.clubs') },
                { value: 'national', label: t('teams.nations') },
              ]}
            />
          </div>

          <div className="mb-3 flex items-center justify-between text-xs text-muted">
            <span>
              <span className="font-semibold text-ink">{formatNumber(items.length)}</span> squadre
            </span>
            <span>{formatNumber(items.reduce((sum, team) => sum + team.shirtCount, 0))} magliette</span>
          </div>

          {items.length === 0 ? (
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title={t('common.noResults')}
              description={t('teams.search')}
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {items.map((team) => (
                <article
                  key={team.id}
                  className="group relative overflow-hidden rounded-2xl border border-line bg-card p-4 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift"
                >
                  <div className="flex items-start gap-3">
                    <Link
                      to={`/collezione?teamId=${team.id}`}
                      className="shrink-0"
                      aria-label={`${team.name} — ${t('teams.view')}`}
                    >
                      <TeamLogo name={team.name} logoUrl={team.logoUrl} />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/collezione?teamId=${team.id}`}
                        className="block truncate font-display text-[15px] font-semibold tracking-tight text-ink group-hover:text-accent"
                      >
                        {team.name}
                      </Link>
                      <p className="mt-0.5 truncate text-[10px] text-muted">
                        {team.firstSeason && team.lastSeason
                          ? team.firstSeason === team.lastSeason
                            ? team.firstSeason
                            : `${team.firstSeason} – ${team.lastSeason}`
                          : 'Stagioni non indicate'}
                      </p>
                    </div>
                    <IconButton
                      label={t('teams.rename')}
                      variant="ghost"
                      className="h-7 w-7 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100"
                      onClick={() => openRename(team)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </IconButton>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-1.5">
                    <Badge tone="accent">
                      {team.shirtCount} {team.shirtCount === 1 ? t('teams.shirt') : t('teams.shirts')}
                    </Badge>
                    {team.favorites > 0 ? (
                      <Badge tone="warning">
                        <Star className="h-2.5 w-2.5 fill-current" /> {team.favorites}
                      </Badge>
                    ) : null}
                    {team.national > 0 ? (
                      <Badge tone="info">
                        <Flag className="h-2.5 w-2.5" /> {t('teams.national')}
                      </Badge>
                    ) : (
                      <Badge tone="muted">
                        <Shield className="h-2.5 w-2.5" /> {t('teams.clubs')}
                      </Badge>
                    )}
                    {team.externalProvider === 'api_football' ? (
                      <Badge tone="muted">{t('teams.footballBadge')}</Badge>
                    ) : null}
                  </div>
                  <Link
                    to={`/collezione?teamId=${team.id}`}
                    className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[10px] font-medium text-accent"
                  >
                    {t('teams.view')}
                    <span aria-hidden="true">→</span>
                  </Link>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('teams.add')}
        description={t('teams.addHint')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={() => void createNewTeam()} loading={creating} disabled={!createName.trim()}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label={t('teams.name')} htmlFor="team-create-name">
            <Input
              id="team-create-name"
              value={createName}
              onChange={(event) => setCreateName(event.target.value)}
              placeholder={t('teams.namePlaceholder')}
              maxLength={120}
              autoFocus
            />
          </Field>
          <Field label={t('teams.logo')} htmlFor="team-create-logo" hint={t('teams.logoHint')} optional>
            <Input
              id="team-create-logo"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => setCreateLogoFile(event.target.files?.[0] ?? null)}
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={Boolean(renaming)}
        onClose={() => setRenaming(null)}
        title={t('teams.rename')}
        description={t('teams.renameHint')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRenaming(null)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={() => void rename()} loading={saving} disabled={!name.trim()}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label={t('filter.team')} htmlFor="rename-team">
            <Input
              id="rename-team"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={120}
              autoFocus
            />
          </Field>
          {renaming ? (
            <div className="flex items-center gap-3 rounded-xl border border-line bg-surface/50 p-3">
              <TeamLogo name={renaming.name} logoUrl={renaming.logoUrl} className="h-12 w-12" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{renaming.name}</p>
                <p className="text-[11px] text-muted">{renaming.logoUrl ? t('teams.logo') : t('teams.logoHint')}</p>
              </div>
            </div>
          ) : null}
          <Field label={t('teams.logoNew')} htmlFor="team-rename-logo" hint={t('teams.logoHint')} optional>
            <Input
              id="team-rename-logo"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                setRenameLogoFile(file);
                if (file) setRemoveLogo(false);
              }}
            />
          </Field>
          {renaming?.logoUrl ? (
            <Checkbox
              label={t('teams.logoRemove')}
              checked={removeLogo}
              onChange={(checked) => {
                setRemoveLogo(checked);
                if (checked) setRenameLogoFile(null);
              }}
              disabled={Boolean(renameLogoFile)}
            />
          ) : null}
        </div>
      </Modal>

      <FootballImportModal open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
}
