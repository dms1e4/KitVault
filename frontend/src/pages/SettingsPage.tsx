import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  Globe,
  HardDrive,
  Info,
  KeyRound,
  Loader2,
  LogOut,
  Moon,
  RefreshCw,
  Save,
  Shield,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  UploadCloud,
  Wrench,
} from 'lucide-react';
import type { BackupInfo, ImportPreview, ImportResult } from '@kitvault/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button, IconButton } from '@/components/ui/Button';
import { Checkbox, Field, Input, Select, Toggle } from '@/components/ui/Field';
import { ErrorState, PageSkeleton } from '@/components/ui/Feedback';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/lib/auth';
import { useDocumentTitle, useSettings } from '@/lib/queries';
import { useTheme } from '@/lib/theme';
import { api } from '@/lib/api';
import { clearMediaCache } from '@/lib/pwa-cache';
import { useQueryClient } from '@tanstack/react-query';
import { cn, downloadByAnchor, formatBytes, formatDateTime, formatNumber } from '@/lib/utils';
import { t } from '@/i18n/it';

type Tab = 'account' | 'preferences' | 'data' | 'maintenance' | 'about';

function SectionCard({
  title,
  description,
  icon,
  children,
  action,
}: {
  title: string;
  description?: string;
  icon: ReactNode;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            {icon}
          </span>
          <div>
            <h2 className="section-title">{title}</h2>
            {description ? <p className="mt-0.5 text-xs leading-5 text-muted">{description}</p> : null}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function useInstallPrompt() {
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    const handler = (installEvent: Event) => {
      installEvent.preventDefault();
      setEvent(installEvent as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    const media = window.matchMedia('(display-mode: standalone)');
    setInstalled(media.matches);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);
  return {
    available: Boolean(event),
    installed,
    prompt: async () => {
      if (!event) return;
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
      setEvent(null);
    },
  };
}

export default function SettingsPage() {
  useDocumentTitle(t('settings.title'));
  const settingsQuery = useSettings();
  const { me, logout } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('preferences');
  const [prefs, setPrefs] = useState({
    collectionTitle: '',
    publicBaseUrl: '',
    keepOriginals: false,
    maxUploadMb: 25,
    labelPreset: '3x8' as '2x4' | '3x8' | '2x6' | '4x10',
  });
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const [savingPassword, setSavingPassword] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [backupList, setBackupList] = useState<BackupInfo[]>([]);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [maintenance, setMaintenance] = useState<string | null>(null);
  const [cleanOpen, setCleanOpen] = useState(false);
  const [footballKey, setFootballKey] = useState('');
  const [savingFootball, setSavingFootball] = useState(false);
  const [testingFootball, setTestingFootball] = useState(false);
  const [removeFootballOpen, setRemoveFootballOpen] = useState(false);
  const [footballStatus, setFootballStatus] = useState<
    | { ok: true; plan: string | null; current: number | null; limit: number | null }
    | { ok: false; message: string }
    | null
  >(null);
  const [restoreState, setRestoreState] = useState<{ fileName?: string; file?: File } | null>(null);
  const [restoreConfirm, setRestoreConfirm] = useState(false);
  const [restoreUnderstood, setRestoreUnderstood] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreDone, setRestoreDone] = useState(false);
  const theme = useTheme();
  const install = useInstallPrompt();

  useEffect(() => {
    if (!settingsQuery.data) return;
    setPrefs({
      collectionTitle: settingsQuery.data.settings.collectionTitle,
      publicBaseUrl: settingsQuery.data.settings.publicBaseUrl ?? '',
      keepOriginals: settingsQuery.data.settings.keepOriginals,
      maxUploadMb: settingsQuery.data.settings.maxUploadMb,
      labelPreset: settingsQuery.data.settings.labelPreset,
    });
  }, [settingsQuery.data]);

  const loadBackups = async () => {
    setLoadingBackups(true);
    try {
      const result = await api<{ items: BackupInfo[] }>('/backups');
      setBackupList(result.items);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setLoadingBackups(false);
    }
  };

  useEffect(() => {
    if (tab === 'data') void loadBackups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const savePreferences = async () => {
    setSavingPrefs(true);
    try {
      await api('/settings', {
        method: 'PATCH',
        body: {
          collectionTitle: prefs.collectionTitle.trim(),
          publicBaseUrl: prefs.publicBaseUrl.trim() || null,
          keepOriginals: prefs.keepOriginals,
          maxUploadMb: prefs.maxUploadMb,
          labelPreset: prefs.labelPreset,
        },
      });
      await queryClient.invalidateQueries();
      toast.success(t('settings.preferencesSaved'));
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSavingPrefs(false);
    }
  };

  const changePassword = async () => {
    if (passwords.next.length < 10) {
      toast.error(t('settings.passwordMin'));
      return;
    }
    if (passwords.next !== passwords.confirm) {
      toast.error(t('settings.passwordMismatch'));
      return;
    }
    setSavingPassword(true);
    try {
      await api('/auth/password', {
        method: 'POST',
        body: { currentPassword: passwords.current, newPassword: passwords.next },
      });
      await clearMediaCache();
      setPasswords({ current: '', next: '', confirm: '' });
      toast.success(t('settings.passwordChanged'));
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSavingPassword(false);
    }
  };

  const createBackup = async () => {
    setCreatingBackup(true);
    try {
      await api('/backups', { method: 'POST' });
      toast.success(t('settings.backupCreated'));
      await loadBackups();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setCreatingBackup(false);
    }
  };

  const deleteBackup = async (fileName: string) => {
    try {
      await api(`/backups/${encodeURIComponent(fileName)}`, { method: 'DELETE' });
      await loadBackups();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const runRestore = async () => {
    if (!restoreState) return;
    setRestoring(true);
    try {
      let result: { message: string };
      if (restoreState.file) {
        const formData = new FormData();
        formData.append('file', restoreState.file);
        result = await api(`/backup/restore`, { method: 'POST', formData });
      } else {
        result = await api(`/backup/restore-existing`, {
          method: 'POST',
          body: { fileName: restoreState.fileName },
        });
      }
      setRestoreDone(true);
      toast.success(result.message);
      window.setTimeout(() => window.location.reload(), 5000);
    } catch (error) {
      toast.error((error as Error).message);
      setRestoring(false);
    }
  };

  const saveFootballKey = async () => {
    const key = footballKey.trim();
    if (!key) return;
    setSavingFootball(true);
    try {
      await api('/settings', { method: 'PATCH', body: { apiFootballKey: key } });
      setFootballKey('');
      setFootballStatus(null);
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
      toast.success(t('settings.footballKeySaved'));
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSavingFootball(false);
    }
  };

  const removeFootballKey = async () => {
    setSavingFootball(true);
    try {
      await api('/settings', { method: 'PATCH', body: { apiFootballKey: null } });
      setFootballKey('');
      setFootballStatus(null);
      setRemoveFootballOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
      toast.success(t('settings.footballKeyRemoved'));
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSavingFootball(false);
    }
  };

  const testFootball = async () => {
    setTestingFootball(true);
    setFootballStatus(null);
    try {
      const result = await api<{
        configured: boolean;
        plan: string | null;
        requestsCurrent: number | null;
        requestsLimitDay: number | null;
      }>('/meta/football/status');
      setFootballStatus({
        ok: true,
        plan: result.plan,
        current: result.requestsCurrent,
        limit: result.requestsLimitDay,
      });
      toast.success(t('settings.footballTestOk'));
    } catch (error) {
      const message = (error as Error).message;
      setFootballStatus({ ok: false, message });
      toast.error(message);
    } finally {
      setTestingFootball(false);
    }
  };

  const runMaintenance = async (action: 'optimize' | 'vacuum' | 'rebuild-fts' | 'clean-orphans') => {
    setMaintenance(action);
    try {
      await api('/settings/maintenance', { method: 'POST', body: { action } });
      await queryClient.invalidateQueries();
      toast.success(t('settings.maintenanceDone'));
      setCleanOpen(false);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setMaintenance(null);
    }
  };

  if (settingsQuery.isLoading) return <PageSkeleton />;
  if (settingsQuery.isError || !settingsQuery.data) {
    return (
      <ErrorState
        message={(settingsQuery.error as Error | null)?.message}
        onRetry={() => void settingsQuery.refetch()}
      />
    );
  }
  const { app, storage } = settingsQuery.data;
  const footballConfigured = settingsQuery.data.settings.apiFootballConfigured;

  const tabs: { value: Tab; label: string }[] = [
    { value: 'preferences', label: t('settings.preferences') },
    { value: 'account', label: t('settings.account') },
    { value: 'data', label: t('settings.data') },
    { value: 'maintenance', label: t('settings.maintenance') },
    { value: 'about', label: t('settings.about') },
  ];

  return (
    <div className="animate-fade-in">
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />

      <div className="card mb-5 p-2">
        <div className="flex gap-1 overflow-x-auto hide-scrollbar">
          {tabs.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setTab(item.value)}
              className={cn(
                'shrink-0 rounded-xl px-3.5 py-2 text-[12px] font-medium transition',
                tab === item.value ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-surface hover:text-ink',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'preferences' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <SectionCard
            title="Aspetto"
            description="Il tema viene salvato solo su questo dispositivo."
            icon={theme.resolved === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          >
            <SegmentedControl
              ariaLabel="Tema"
              value={theme.theme}
              onChange={theme.setTheme}
              options={[
                { value: 'light', label: 'Chiaro', icon: <Sun className="h-3.5 w-3.5" /> },
                { value: 'dark', label: 'Scuro', icon: <Moon className="h-3.5 w-3.5" /> },
                { value: 'system', label: 'Sistema' },
              ]}
            />
          </SectionCard>

          <SectionCard
            title="Collezione"
            description="Nome e comportamento generale dell'archivio."
            icon={<ShirtIcon />}
          >
            <div className="space-y-4">
              <Field label={t('settings.collectionTitle')} htmlFor="settings-title">
                <Input
                  id="settings-title"
                  value={prefs.collectionTitle}
                  onChange={(event) => setPrefs((current) => ({ ...current, collectionTitle: event.target.value }))}
                  maxLength={120}
                />
              </Field>
              <Field
                label={t('settings.publicBaseUrl')}
                htmlFor="settings-baseurl"
                hint={t('settings.publicBaseUrlHint')}
              >
                <Input
                  id="settings-baseurl"
                  type="url"
                  value={prefs.publicBaseUrl}
                  onChange={(event) => setPrefs((current) => ({ ...current, publicBaseUrl: event.target.value }))}
                  placeholder="https://kitvault.example.ts.net"
                />
              </Field>
            </div>
          </SectionCard>

          <SectionCard
            title="Fotografie"
            description="Compressione, originali e limiti di caricamento."
            icon={<HardDrive className="h-4 w-4" />}
          >
            <div className="space-y-5">
              <Toggle
                checked={prefs.keepOriginals}
                onChange={(value) => setPrefs((current) => ({ ...current, keepOriginals: value }))}
                label={t('settings.keepOriginals')}
                description={t('settings.keepOriginalsHint')}
              />
              <Field label={t('settings.maxUpload')} htmlFor="settings-maxupload">
                <Input
                  id="settings-maxupload"
                  type="number"
                  min={1}
                  max={100}
                  value={prefs.maxUploadMb}
                  onChange={(event) =>
                    setPrefs((current) => ({
                      ...current,
                      maxUploadMb: Math.min(100, Math.max(1, Number(event.target.value) || 1)),
                    }))
                  }
                />
              </Field>
              <Field label={t('settings.labelPreset')} htmlFor="settings-labelpreset">
                <Select
                  id="settings-labelpreset"
                  value={prefs.labelPreset}
                  onChange={(event) =>
                    setPrefs((current) => ({ ...current, labelPreset: event.target.value as typeof prefs.labelPreset }))
                  }
                >
                  <option value="2x4">{t('print.format2x4')}</option>
                  <option value="3x8">{t('print.format3x8')}</option>
                  <option value="2x6">{t('print.format2x6')}</option>
                  <option value="4x10">{t('print.format4x10')}</option>
                </Select>
              </Field>
            </div>
          </SectionCard>

          <div className="lg:col-span-2">
            <SectionCard
              title={t('settings.footballTitle')}
              description={t('settings.footballDescription')}
              icon={<Globe className="h-4 w-4" />}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium',
                    footballConfigured ? 'bg-accent-soft text-accent' : 'bg-line/40 text-muted',
                  )}
                >
                  <span
                    className={cn('h-1.5 w-1.5 rounded-full', footballConfigured ? 'bg-accent' : 'bg-muted')}
                    aria-hidden="true"
                  />
                  {footballConfigured ? t('settings.footballConfigured') : t('settings.footballNotConfigured')}
                </span>
              </div>
              <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
                <Field
                  label={t('settings.footballKeyLabel')}
                  htmlFor="settings-football-key"
                  hint={t('settings.footballKeyHint')}
                >
                  <Input
                    id="settings-football-key"
                    type="password"
                    value={footballKey}
                    onChange={(event) => setFootballKey(event.target.value)}
                    placeholder={t('settings.footballKeyPlaceholder')}
                    autoComplete="off"
                    maxLength={300}
                  />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button
                    onClick={() => void saveFootballKey()}
                    loading={savingFootball}
                    disabled={!footballKey.trim()}
                    icon={<Save className="h-4 w-4" />}
                  >
                    {t('settings.footballKeySave')}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => void testFootball()}
                    loading={testingFootball}
                    disabled={!footballConfigured || savingFootball}
                    icon={<RefreshCw className="h-4 w-4" />}
                  >
                    {t('settings.footballTest')}
                  </Button>
                  {footballConfigured ? (
                    <Button
                      variant="danger"
                      onClick={() => setRemoveFootballOpen(true)}
                      disabled={savingFootball || testingFootball}
                      icon={<Trash2 className="h-4 w-4" />}
                    >
                      {t('settings.footballKeyRemove')}
                    </Button>
                  ) : null}
                </div>
              </div>
              {footballStatus ? (
                <div
                  className={cn(
                    'mt-3 rounded-xl border px-3 py-2.5 text-xs leading-5',
                    footballStatus.ok
                      ? 'border-accent/25 bg-accent-soft/40 text-ink'
                      : 'border-danger/25 bg-danger/5 text-danger',
                  )}
                  role={footballStatus.ok ? 'status' : 'alert'}
                >
                  {footballStatus.ok ? (
                    <>
                      <p className="font-medium text-accent">{t('settings.footballTestOk')}</p>
                      <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-muted">
                        {footballStatus.plan ? (
                          <span>{t('settings.footballTestPlan', { plan: footballStatus.plan })}</span>
                        ) : null}
                        {footballStatus.current !== null && footballStatus.limit !== null ? (
                          <span>
                            {t('settings.footballTestRemaining', {
                              remaining: Math.max(0, footballStatus.limit - footballStatus.current),
                            })}
                          </span>
                        ) : null}
                        {footballStatus.limit !== null ? (
                          <span>{t('settings.footballTestLimit', { limit: footballStatus.limit })}</span>
                        ) : null}
                      </p>
                    </>
                  ) : (
                    footballStatus.message
                  )}
                </div>
              ) : null}
              <p className="mt-3 text-[11px] leading-5 text-muted">{t('settings.footballRevocationHint')}</p>
            </SectionCard>
          </div>

          <div className="flex items-end lg:col-span-2">
            <Button
              onClick={() => void savePreferences()}
              loading={savingPrefs}
              icon={<Save className="h-4 w-4" />}
              className="w-full"
            >
              {t('settings.savePreferences')}
            </Button>
          </div>
        </div>
      ) : null}

      {tab === 'account' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <SectionCard
            title={t('settings.account')}
            description="Account amministratore locale."
            icon={<Shield className="h-4 w-4" />}
          >
            <dl className="divide-y divide-line/60 text-sm">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-muted">{t('settings.username')}</dt>
                <dd className="font-medium text-ink">{me?.user.username}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-muted">Creato il</dt>
                <dd className="font-medium text-ink">{formatDateTime(me?.user.createdAt)}</dd>
              </div>
            </dl>
            <Button
              variant="danger"
              className="mt-5"
              onClick={() => void logout()}
              icon={<LogOut className="h-4 w-4" />}
            >
              {t('settings.logout')}
            </Button>
          </SectionCard>
          <SectionCard
            title={t('settings.changePassword')}
            description="La modifica disconnette le altre sessioni attive."
            icon={<KeyRound className="h-4 w-4" />}
          >
            <div className="space-y-3">
              <Field label={t('settings.currentPassword')} htmlFor="pass-current">
                <Input
                  id="pass-current"
                  type="password"
                  value={passwords.current}
                  onChange={(event) => setPasswords((current) => ({ ...current, current: event.target.value }))}
                  autoComplete="current-password"
                />
              </Field>
              <Field label={t('settings.newPassword')} htmlFor="pass-new">
                <Input
                  id="pass-new"
                  type="password"
                  value={passwords.next}
                  onChange={(event) => setPasswords((current) => ({ ...current, next: event.target.value }))}
                  autoComplete="new-password"
                />
              </Field>
              <Field label={t('settings.confirmNewPassword')} htmlFor="pass-confirm">
                <Input
                  id="pass-confirm"
                  type="password"
                  value={passwords.confirm}
                  onChange={(event) => setPasswords((current) => ({ ...current, confirm: event.target.value }))}
                  autoComplete="new-password"
                />
              </Field>
              <Button
                onClick={() => void changePassword()}
                loading={savingPassword}
                disabled={!passwords.current || !passwords.next}
              >
                {t('common.save')}
              </Button>
            </div>
          </SectionCard>
        </div>
      ) : null}

      {tab === 'data' ? (
        <div className="space-y-4">
          <SectionCard
            title={t('settings.importExport')}
            description={t('settings.importExportText')}
            icon={<FileSpreadsheet className="h-4 w-4" />}
          >
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => downloadByAnchor('/api/export/csv')}
                icon={<Download className="h-4 w-4" />}
              >
                {t('settings.exportCsv')}
              </Button>
              <Button
                variant="secondary"
                onClick={() => downloadByAnchor('/api/export/json')}
                icon={<FileJson className="h-4 w-4" />}
              >
                {t('settings.exportJson')}
              </Button>
              <Button
                variant="secondary"
                onClick={() => downloadByAnchor('/api/export/template.csv')}
                icon={<FileSpreadsheet className="h-4 w-4" />}
              >
                {t('settings.templateCsv')}
              </Button>
              <Button onClick={() => setImportOpen(true)} icon={<Upload className="h-4 w-4" />}>
                {t('settings.importData')}
              </Button>
            </div>
            <p className="mt-3 text-[11px] leading-5 text-muted">{t('settings.exportNote')}</p>
          </SectionCard>

          <SectionCard
            title={t('settings.backup')}
            description={t('settings.backupText')}
            icon={<Database className="h-4 w-4" />}
          >
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => void createBackup()}
                loading={creatingBackup}
                icon={<Database className="h-4 w-4" />}
              >
                {t('settings.createBackup')}
              </Button>
              <Button
                variant="secondary"
                onClick={() => downloadByAnchor('/api/backup/download')}
                icon={<Download className="h-4 w-4" />}
              >
                {t('settings.downloadBackup')}
              </Button>
              <label className="inline-flex">
                <input
                  type="file"
                  accept=".zip,application/zip"
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      setRestoreState({ file });
                      setRestoreConfirm(true);
                      setRestoreUnderstood(false);
                    }
                    event.target.value = '';
                  }}
                />
                <span className="inline-flex h-10 cursor-pointer select-none items-center justify-center gap-2 rounded-xl border border-line bg-card px-4 text-sm font-medium text-ink transition hover:bg-surface">
                  <UploadCloud className="h-4 w-4" /> {t('settings.restoreBackup')}
                </span>
              </label>
            </div>

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold text-ink">{t('settings.backupList')}</p>
                <IconButton label="Aggiorna elenco" variant="ghost" onClick={() => void loadBackups()}>
                  <RefreshCw className={cn('h-3.5 w-3.5', loadingBackups && 'animate-spin')} />
                </IconButton>
              </div>
              {backupList.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line px-3 py-5 text-center text-xs text-muted">
                  {t('settings.noBackups')}
                </p>
              ) : (
                <ul className="divide-y divide-line/60 rounded-xl border border-line">
                  {backupList.map((backup) => (
                    <li key={backup.fileName} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                      <Database className="h-3.5 w-3.5 shrink-0 text-muted" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-medium text-ink">{backup.fileName}</p>
                        <p className="text-[10px] text-muted">
                          {formatDateTime(backup.createdAt)} · {formatBytes(backup.sizeBytes)}
                        </p>
                      </div>
                      <a
                        href={`/api/backups/${encodeURIComponent(backup.fileName)}/download`}
                        className="rounded-lg px-2 py-1 text-[10px] font-medium text-accent hover:bg-accent-soft"
                        download
                      >
                        {t('common.download')}
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setRestoreState({ fileName: backup.fileName });
                          setRestoreConfirm(true);
                          setRestoreUnderstood(false);
                        }}
                        className="rounded-lg px-2 py-1 text-[10px] font-medium text-muted hover:bg-surface hover:text-ink"
                      >
                        {t('settings.restoreExisting')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteBackup(backup.fileName)}
                        className="rounded-lg p-1 text-muted hover:bg-danger/10 hover:text-danger"
                        aria-label={t('settings.deleteBackup')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </SectionCard>
        </div>
      ) : null}

      {tab === 'maintenance' ? (
        <div className="space-y-4">
          <SectionCard
            title={t('settings.storage')}
            description="Spazio effettivamente occupato sul disco del server."
            icon={<HardDrive className="h-4 w-4" />}
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-surface p-4">
                <p className="text-[10px] uppercase tracking-wider text-muted">{t('settings.databaseSize')}</p>
                <p className="mt-1 font-display text-xl font-semibold text-ink">{formatBytes(storage.databaseBytes)}</p>
              </div>
              <div className="rounded-xl bg-surface p-4">
                <p className="text-[10px] uppercase tracking-wider text-muted">{t('settings.uploadsSize')}</p>
                <p className="mt-1 font-display text-xl font-semibold text-ink">{formatBytes(storage.uploadsBytes)}</p>
                <p className="text-[10px] text-muted">{formatNumber(storage.photoCount)} fotografie</p>
              </div>
              <div className="rounded-xl bg-surface p-4">
                <p className="text-[10px] uppercase tracking-wider text-muted">{t('settings.backupsSize')}</p>
                <p className="mt-1 font-display text-xl font-semibold text-ink">{formatBytes(storage.backupsBytes)}</p>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title={t('settings.maintenance')}
            description={t('settings.maintenanceText')}
            icon={<Wrench className="h-4 w-4" />}
          >
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => void runMaintenance('optimize')}
                loading={maintenance === 'optimize'}
                icon={<RefreshCw className="h-4 w-4" />}
              >
                {t('settings.optimize')}
              </Button>
              <Button
                variant="secondary"
                onClick={() => void runMaintenance('vacuum')}
                loading={maintenance === 'vacuum'}
                icon={<Database className="h-4 w-4" />}
              >
                {t('settings.vacuum')}
              </Button>
              <Button
                variant="secondary"
                onClick={() => void runMaintenance('rebuild-fts')}
                loading={maintenance === 'rebuild-fts'}
                icon={<RefreshCw className="h-4 w-4" />}
              >
                {t('settings.rebuildSearch')}
              </Button>
              <Button
                variant="outline"
                onClick={() => setCleanOpen(true)}
                loading={maintenance === 'clean-orphans'}
                icon={<Trash2 className="h-4 w-4" />}
              >
                {t('settings.cleanOrphans')}
              </Button>
            </div>
            <p className="mt-4 flex items-start gap-2 text-[11px] leading-5 text-muted">
              <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
              Prima di un intervento importante crea un backup completo dalla sezione Dati.
            </p>
          </SectionCard>
        </div>
      ) : null}

      {tab === 'about' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <SectionCard
            title={t('settings.about')}
            description={t('settings.localFirst')}
            icon={<Info className="h-4 w-4" />}
          >
            <dl className="divide-y divide-line/60 text-sm">
              <div className="flex justify-between py-2.5">
                <dt className="text-muted">{t('settings.version')}</dt>
                <dd className="font-mono text-xs text-ink">{app.version}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted">{t('settings.schema')}</dt>
                <dd className="font-mono text-xs text-ink">{app.schemaVersion}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted">{t('settings.environment')}</dt>
                <dd className="text-xs text-ink">{app.env}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted">Database</dt>
                <dd className="text-xs text-ink">SQLite · WAL</dd>
              </div>
            </dl>
          </SectionCard>
          <SectionCard
            title={t('settings.pwaTitle')}
            description={t('settings.pwaText')}
            icon={<Smartphone className="h-4 w-4" />}
          >
            {install.installed ? (
              <div className="flex items-center gap-2 rounded-xl bg-accent-soft px-4 py-3 text-xs text-accent">
                <CheckCircle2 className="h-4 w-4" /> KitVault è già installato su questo dispositivo.
              </div>
            ) : install.available ? (
              <Button onClick={() => void install.prompt()} icon={<Smartphone className="h-4 w-4" />}>
                Installa KitVault
              </Button>
            ) : (
              <div className="space-y-2 text-xs leading-6 text-muted">
                <p>Apri questa pagina in Safari (iPhone) o Chrome (desktop) tramite HTTPS.</p>
                <p>
                  iPhone: tocca <strong className="text-ink">Condividi</strong> →{' '}
                  <strong className="text-ink">Aggiungi alla schermata Home</strong>.
                </p>
                <p>Desktop: usa l'icona di installazione nella barra degli indirizzi.</p>
              </div>
            )}
          </SectionCard>
        </div>
      ) : null}

      <ImportWizard open={importOpen} onClose={() => setImportOpen(false)} />

      <Modal
        open={restoreConfirm}
        onClose={() => {
          if (!restoring) {
            setRestoreConfirm(false);
            setRestoreState(null);
          }
        }}
        title={t('settings.restoreTitle')}
        description={t('settings.restoreText')}
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setRestoreConfirm(false);
                setRestoreState(null);
              }}
              disabled={restoring}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              onClick={() => void runRestore()}
              loading={restoring}
              disabled={!restoreUnderstood || restoreDone}
            >
              {restoreDone ? 'Riavvio…' : t('settings.restoreConfirm')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-danger/20 bg-danger/5 p-3 text-xs leading-5 text-danger">
            <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
            {t('settings.backupWarning')}
          </div>
          {restoreState?.fileName ? (
            <p className="text-xs text-muted">
              Backup: <span className="font-mono text-ink">{restoreState.fileName}</span>
            </p>
          ) : null}
          {restoreState?.file ? (
            <p className="text-xs text-muted">
              File: <span className="font-medium text-ink">{restoreState.file.name}</span> (
              {formatBytes(restoreState.file.size)})
            </p>
          ) : null}
          <Checkbox
            checked={restoreUnderstood}
            onChange={setRestoreUnderstood}
            label="Comprendo che database e fotografie attuali saranno sostituiti."
            description="Verrà creato automaticamente un backup preventivo sul server."
            disabled={restoring}
          />
          {restoreDone ? (
            <div className="flex items-center gap-2 rounded-xl bg-accent-soft px-3 py-2 text-xs text-accent">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Ripristino completato, riavvio in corso. La pagina si
              ricaricherà.
            </div>
          ) : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={cleanOpen}
        onClose={() => setCleanOpen(false)}
        onConfirm={() => void runMaintenance('clean-orphans')}
        title={t('settings.cleanOrphans')}
        description="Verranno rimossi solo file non più collegati a schede o fotografie nel database. L'operazione è locale e non elimina schede."
        confirmLabel={t('common.confirm')}
        danger
        loading={maintenance === 'clean-orphans'}
      />

      <ConfirmDialog
        open={removeFootballOpen}
        onClose={() => setRemoveFootballOpen(false)}
        onConfirm={() => void removeFootballKey()}
        title={t('settings.footballKeyRemoveTitle')}
        description={t('settings.footballKeyRemoveText')}
        confirmLabel={t('settings.footballKeyRemove')}
        danger
        loading={savingFootball}
      />
    </div>
  );
}

function ShirtIcon() {
  return <ShirtGlyph />;
}

function ShirtGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
      <path d="M8 4 4 7l2 4 2-1v10h8V10l2 1 2-4-4-3-2 2h-4L8 4Z" />
    </svg>
  );
}

function ImportWizard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  const [content, setContent] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setFile(null);
      setContent('');
      setPreview(null);
      setResult(null);
      setError(null);
      setLoading(false);
    }
  }, [open]);

  const chooseFile = async (chosen: File | undefined) => {
    if (!chosen) return;
    if (chosen.size > 25 * 1024 * 1024) {
      setError(t('settings.fileTooLarge'));
      return;
    }
    const extension = chosen.name.split('.').pop()?.toLowerCase();
    if (extension !== 'csv' && extension !== 'json') {
      setError('Formato non supportato: scegli un file CSV o JSON.');
      return;
    }
    setFile(chosen);
    setFormat(extension);
    setPreview(null);
    setResult(null);
    setError(null);
    try {
      const text = await chosen.text();
      setContent(text);
      setLoading(true);
      const parsed = await api<ImportPreview>('/import/preview', {
        method: 'POST',
        body: { format: extension, content: text, skipDuplicates },
      });
      setPreview(parsed);
    } catch (previewError) {
      setError((previewError as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const runImport = async () => {
    if (!content) return;
    setLoading(true);
    setError(null);
    try {
      const imported = await api<ImportResult>('/import', {
        method: 'POST',
        body: { format, content, skipDuplicates },
      });
      setResult(imported);
      toast.success(t('settings.importDone', { created: imported.created, skipped: imported.skipped }));
      await queryClient.invalidateQueries();
    } catch (importError) {
      setError((importError as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!loading) onClose();
      }}
      title={t('settings.importTitle')}
      description="CSV e JSON supportano anteprima, validazione e report. Le fotografie si importano con il backup completo."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            {t('common.close')}
          </Button>
          {preview && !result ? (
            <Button onClick={() => void runImport()} loading={loading} disabled={preview.validRows === 0}>
              {t('settings.importNow')}
            </Button>
          ) : null}
          {result ? <Button onClick={onClose}>{t('common.close')}</Button> : null}
        </>
      }
    >
      {!file ? (
        <div
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            void chooseFile(event.dataTransfer.files[0]);
          }}
          className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-surface/40 px-6 py-14 text-center"
        >
          <UploadCloud className="h-8 w-8 text-muted/50" />
          <p className="mt-3 text-sm font-medium text-ink">{t('settings.dropFile')}</p>
          <p className="mt-1 text-xs text-muted">CSV o JSON · massimo 25 MB</p>
          <Button className="mt-4" variant="secondary" onClick={() => inputRef.current?.click()}>
            {t('settings.chooseFile')}
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            hidden
            onChange={(event) => void chooseFile(event.target.files?.[0])}
          />
          <button
            type="button"
            className="mt-3 text-[11px] text-accent underline-offset-2 hover:underline"
            onClick={() => downloadByAnchor('/api/export/template.csv')}
          >
            {t('settings.templateCsv')}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3">
            {format === 'csv' ? (
              <FileSpreadsheet className="h-5 w-5 text-accent" />
            ) : (
              <FileJson className="h-5 w-5 text-accent" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{file.name}</p>
              <p className="text-[10px] text-muted">
                {formatBytes(file.size)} · {format.toUpperCase()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFile(null);
                setContent('');
                setPreview(null);
                setResult(null);
              }}
              className="text-[11px] text-muted hover:text-ink"
            >
              Cambia
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Analisi in corso…
            </div>
          ) : null}

          {error ? (
            <p className="rounded-xl border border-danger/20 bg-danger/5 px-3 py-2.5 text-xs leading-5 text-danger">
              {error}
            </p>
          ) : null}

          {preview && !result ? (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl bg-surface p-3">
                  <p className="text-[9px] uppercase text-muted">Righe</p>
                  <p className="font-display text-lg font-semibold text-ink">{preview.totalRows}</p>
                </div>
                <div className="rounded-xl bg-surface p-3">
                  <p className="text-[9px] uppercase text-muted">Valide</p>
                  <p className="font-display text-lg font-semibold text-accent">{preview.validRows}</p>
                </div>
                <div className="rounded-xl bg-surface p-3">
                  <p className="text-[9px] uppercase text-muted">Errori</p>
                  <p className="font-display text-lg font-semibold text-danger">{preview.errors.length}</p>
                </div>
                <div className="rounded-xl bg-surface p-3">
                  <p className="text-[9px] uppercase text-muted">Duplicati</p>
                  <p className="font-display text-lg font-semibold text-warning">{preview.duplicates.length}</p>
                </div>
              </div>
              <Checkbox checked={skipDuplicates} onChange={setSkipDuplicates} label={t('settings.skipDuplicates')} />
              {preview.errors.length > 0 ? (
                <div>
                  <p className="mb-1 text-[11px] font-semibold text-danger">{t('settings.importErrors')}</p>
                  <ul className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-line p-2 text-[10px] text-muted">
                    {preview.errors.slice(0, 15).map((row) => (
                      <li key={`${row.row}-${row.message}`}>
                        {t('settings.importErrorRow', { row: row.row, message: row.message })}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {preview.duplicates.length > 0 ? (
                <div>
                  <p className="mb-1 text-[11px] font-semibold text-warning">{t('settings.importDuplicates')}</p>
                  <ul className="max-h-28 space-y-1 overflow-y-auto rounded-lg border border-line p-2 text-[10px] text-muted">
                    {preview.duplicates.slice(0, 10).map((row) => (
                      <li key={`${row.row}-${row.label}`}>
                        Riga {row.row}: {row.label}
                        {row.code ? ` · ${row.code}` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : null}

          {result ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 rounded-xl border border-accent/20 bg-accent-soft/50 px-4 py-3 text-sm text-accent">
                <CheckCircle2 className="h-4 w-4" />
                {t('settings.importDone', { created: result.created, skipped: result.skipped })}
              </div>
              {result.errors.length > 0 ? (
                <ul className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-line p-2 text-[10px] text-muted">
                  {result.errors.slice(0, 15).map((row) => (
                    <li key={`${row.row}-${row.message}`}>
                      {t('settings.importErrorRow', { row: row.row, message: row.message })}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
