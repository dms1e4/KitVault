import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, LockKeyhole, Shirt, ShieldCheck, WifiOff } from 'lucide-react';
import type { AuthMeResponse } from '@kitvault/shared';
import { api, apiErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { t } from '@/i18n/it';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { BrandLockup } from '@/components/layout/Brand';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { useOnline } from '@/components/layout/OfflineBanner';

function AuthArtwork() {
  return (
    <div className="relative hidden overflow-hidden bg-[#0a3a28] text-white lg:flex lg:w-[46%] lg:flex-col lg:justify-between">
      <div
        className="absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 10%, rgba(141, 234, 186, .5), transparent 38%), radial-gradient(circle at 80% 90%, rgba(213, 185, 100, .35), transparent 45%)',
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,.7) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.7) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
        }}
      />
      <div className="relative z-10 p-12">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-white/10 ring-1 ring-white/20 backdrop-blur">
            <Shirt className="h-5 w-5" />
          </span>
          <div>
            <p className="font-display text-[22px] font-semibold tracking-[-0.04em]">KitVault</p>
            <p className="text-[10px] uppercase tracking-[0.24em] text-white/55">Archivio magliette da calcio</p>
          </div>
        </div>
      </div>
      <div className="relative z-10 px-12 pb-16">
        <div className="mb-8 flex items-end gap-3">
          <span className="font-display text-[88px] font-semibold leading-none tracking-[-0.07em] text-white/90">
            01
          </span>
          <span className="mb-3 h-px w-16 bg-white/30" />
          <span className="mb-3 text-[11px] uppercase tracking-[0.18em] text-white/50">Archivio personale</span>
        </div>
        <h1 className="max-w-md font-display text-[38px] font-medium leading-[1.1] tracking-[-0.04em]">
          Ogni maglietta ha una storia. Mettila in ordine.
        </h1>
        <p className="mt-5 max-w-sm text-sm leading-7 text-white/60">
          Fotografie, autenticità, misure, cassetti e QR code. Tutto sul tuo server, per sempre tuo.
        </p>
        <div className="mt-10 flex flex-wrap gap-2">
          {['100% locale', 'Nessun cloud', 'Pronto per iPhone'].map((label) => (
            <span
              key={label}
              className="rounded-full border border-white/15 px-3 py-1.5 text-[10px] font-medium text-white/70"
            >
              {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AuthPortal() {
  const { setupStatus, setSession, error, retry, loading } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const online = useOnline();
  const setup = setupStatus?.setupComplete === false;

  if (error && !setupStatus) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas px-5">
        <div className="w-full max-w-md rounded-2xl border border-line bg-card p-8 text-center shadow-soft">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-warning/10 text-warning">
            <WifiOff className="h-5 w-5" />
          </div>
          <h1 className="mt-5 font-display text-xl font-semibold text-ink">{t('offline.title')}</h1>
          <p className="mt-2 text-sm leading-6 text-muted">{error}</p>
          <Button className="mt-6 w-full" onClick={retry} loading={loading}>
            {t('offline.retry')}
          </Button>
        </div>
      </div>
    );
  }

  if (!setupStatus && loading) {
    return null;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (setup) {
      if (password.length < 10) {
        setFormError(t('auth.passwordMin'));
        return;
      }
      if (password !== confirm) {
        setFormError(t('auth.passwordMismatch'));
        return;
      }
    }
    setSubmitting(true);
    try {
      const response = setup
        ? await api<AuthMeResponse>('/setup', {
            method: 'POST',
            body: { username: username.trim(), password, setupToken: setupToken.trim() || undefined },
          })
        : await api<AuthMeResponse>('/auth/login', {
            method: 'POST',
            body: { username: username.trim(), password },
          });
      setSession(response);
    } catch (submitError) {
      setFormError(apiErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh bg-canvas">
      <AuthArtwork />
      <div className="relative flex min-h-dvh flex-1 flex-col">
        <div className="absolute right-4 top-4 z-10">
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center px-5 py-10 sm:px-10">
          <div className="w-full max-w-[400px]">
            <div className="mb-9 lg:hidden">
              <BrandLockup />
            </div>
            <div className="mb-7 hidden lg:block">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
                {setup ? <ShieldCheck className="h-5 w-5" /> : <LockKeyhole className="h-5 w-5" />}
              </span>
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
              {setup ? 'Primo avvio' : 'Area riservata'}
            </p>
            <h1 className="mt-2 font-display text-[30px] font-semibold tracking-[-0.04em] text-ink">
              {setup ? t('auth.setupTitle') : t('auth.welcome')}
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted">
              {setup ? t('auth.setupSubtitle') : t('auth.loginSubtitle')}
            </p>

            {!online ? (
              <div className="mt-5 flex gap-2 rounded-xl border border-warning/25 bg-warning/10 p-3 text-xs leading-5 text-warning">
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
                {t('offline.text')}
              </div>
            ) : null}

            <form onSubmit={submit} className="mt-7 space-y-4">
              <Field label={t('auth.username')} htmlFor="auth-username">
                <Input
                  id="auth-username"
                  autoFocus
                  autoComplete="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  required
                  minLength={setup ? 3 : 1}
                  maxLength={80}
                  placeholder="admin"
                  className="h-11"
                />
              </Field>
              <Field
                label={t('auth.password')}
                htmlFor="auth-password"
                hint={setup ? 'Minimo 10 caratteri, nessuna password predefinita.' : undefined}
              >
                <div className="relative">
                  <Input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={setup ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    minLength={setup ? 10 : 1}
                    maxLength={200}
                    className="h-11 pr-11"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Nascondi password' : 'Mostra password'}
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:bg-line/50 hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>
              {setup ? (
                <>
                  <Field label={t('auth.confirmPassword')} htmlFor="auth-confirm">
                    <Input
                      id="auth-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirm}
                      onChange={(event) => setConfirm(event.target.value)}
                      required
                      minLength={10}
                      maxLength={200}
                      className="h-11"
                    />
                  </Field>
                  {setupStatus?.requiresSetupToken ? (
                    <Field label={t('auth.setupToken')} htmlFor="auth-token" hint={t('auth.setupTokenHint')}>
                      <div className="relative">
                        <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                        <Input
                          id="auth-token"
                          value={setupToken}
                          onChange={(event) => setSetupToken(event.target.value)}
                          autoComplete="off"
                          className="h-11 pl-9"
                        />
                      </div>
                    </Field>
                  ) : null}
                  <p className="flex items-start gap-1.5 text-[11px] leading-5 text-muted">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                    {t('auth.firstRunNote')}
                  </p>
                </>
              ) : null}

              {formError ? (
                <p
                  className="rounded-xl border border-danger/20 bg-danger/5 px-3 py-2.5 text-xs leading-5 text-danger"
                  role="alert"
                >
                  {formError}
                </p>
              ) : null}

              <Button type="submit" size="lg" className="mt-2 w-full" loading={submitting}>
                {submitting
                  ? setup
                    ? t('auth.creating')
                    : t('auth.loggingIn')
                  : setup
                    ? t('auth.createAccount')
                    : t('auth.login')}
              </Button>
            </form>

            <div className="mt-8 space-y-2 border-t border-line pt-5">
              <p className="flex items-center gap-1.5 text-[11px] text-muted">
                <LockKeyhole className="h-3 w-3" />
                {t('auth.demoNote')}
              </p>
              <p className="text-[10px] uppercase tracking-[0.14em] text-muted/70">
                KitVault · v{setupStatus?.version ?? '1.0.0'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SplashScreen() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-canvas">
      <div className="flex h-14 w-14 animate-pulse items-center justify-center rounded-2xl bg-accent text-accent-ink">
        <Shirt className="h-7 w-7" />
      </div>
      <div className="text-center">
        <p className="font-display text-lg font-semibold tracking-tight text-ink">KitVault</p>
        <p className="mt-1 text-[11px] text-muted">Caricamento della collezione…</p>
      </div>
    </div>
  );
}
