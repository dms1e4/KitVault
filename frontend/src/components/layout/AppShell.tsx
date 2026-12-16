import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BadgeEuro,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Plus,
  QrCode,
  Search,
  Settings,
  Shirt,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { t } from '@/i18n/it';
import { Brand } from './Brand';
import { ThemeToggle } from './ThemeToggle';
import { OfflineBanner } from './OfflineBanner';
import { IconButton } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Field';

const mainNav = [
  { to: '/', label: t('nav.dashboard'), icon: LayoutDashboard, end: true },
  { to: '/collezione', label: t('nav.collection'), icon: Shirt },
  { to: '/preferiti', label: t('nav.favorites'), icon: Star },
  { to: '/da-vendere', label: t('nav.forSale'), icon: BadgeEuro },
];

const catalogNav = [
  { to: '/squadre', label: t('nav.teams'), icon: Users },
  { to: '/posizioni', label: t('nav.locationsShort'), icon: MapPin },
  { to: '/statistiche', label: t('nav.stats'), icon: BarChart3 },
  { to: '/stampa-etichette', label: t('nav.labels'), icon: QrCode },
];

const systemNav = [
  { to: '/cestino', label: t('nav.trash'), icon: Trash2 },
  { to: '/impostazioni', label: t('nav.settings'), icon: Settings },
];

function SidebarLink({
  to,
  label,
  icon: Icon,
  end,
  onNavigate,
}: {
  to: string;
  label: string;
  icon: typeof Shirt;
  end?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'group flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium transition',
          isActive ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-surface hover:text-ink',
        )
      }
      title={label}
    >
      <Icon className="h-[17px] w-[17px]" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </NavLink>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { me, logout } = useAuth();
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-6 pt-6">
        <Brand />
      </div>
      <div className="px-3">
        <Link
          to="/aggiungi"
          onClick={onNavigate}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-ink px-3 text-[13px] font-semibold text-canvas transition hover:opacity-90 dark:bg-accent dark:text-accent-ink"
        >
          <Plus className="h-4 w-4" />
          {t('nav.add')}
        </Link>
      </div>
      <nav className="mt-6 min-h-0 flex-1 space-y-6 overflow-y-auto px-3 pb-4" aria-label="Navigazione principale">
        <div className="space-y-0.5">
          {mainNav.map((item) => (
            <SidebarLink key={item.to} {...item} onNavigate={onNavigate} />
          ))}
        </div>
        <div>
          <p className="mb-1.5 px-3 text-[9px] font-semibold uppercase tracking-[0.18em] text-muted/70">Catalogo</p>
          <div className="space-y-0.5">
            {catalogNav.map((item) => (
              <SidebarLink key={item.to} {...item} onNavigate={onNavigate} />
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1.5 px-3 text-[9px] font-semibold uppercase tracking-[0.18em] text-muted/70">Sistema</p>
          <div className="space-y-0.5">
            {systemNav.map((item) => (
              <SidebarLink key={item.to} {...item} onNavigate={onNavigate} />
            ))}
          </div>
        </div>
      </nav>
      <div className="border-t border-line p-3">
        <div className="flex items-center gap-2 rounded-xl p-1.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold uppercase text-accent">
            {me?.user.username.slice(0, 2)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-ink">{me?.user.username}</p>
            <p className="text-[10px] text-muted">Amministratore</p>
          </div>
          <ThemeToggle />
          <IconButton label={t('settings.logout')} onClick={() => void logout()} variant="ghost" size="icon">
            <LogOut className="h-4 w-4" />
          </IconButton>
        </div>
      </div>
    </div>
  );
}

function MobileMoreMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { logout, me } = useAuth();
  return (
    <Drawer open={open} onClose={onClose} title={t('nav.more')} side="right">
      <div className="space-y-6">
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold uppercase text-accent">
            {me?.user.username.slice(0, 2)}
          </span>
          <div>
            <p className="text-sm font-semibold text-ink">{me?.user.username}</p>
            <p className="text-[11px] text-muted">Amministratore</p>
          </div>
        </div>
        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Catalogo</p>
          <div className="space-y-1">
            {catalogNav.map((item) => (
              <SidebarLink key={item.to} {...item} onNavigate={onClose} />
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Altro</p>
          <div className="space-y-1">
            {mainNav.slice(2).map((item) => (
              <SidebarLink key={item.to} {...item} onNavigate={onClose} />
            ))}
            {systemNav.map((item) => (
              <SidebarLink key={item.to} {...item} onNavigate={onClose} />
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            onClose();
            void logout();
          }}
          className="flex w-full items-center gap-2 rounded-xl border border-line px-3 py-3 text-sm font-medium text-danger hover:bg-danger/5"
        >
          <LogOut className="h-4 w-4" />
          {t('settings.logout')}
        </button>
        <p className="text-center text-[10px] leading-5 text-muted">KitVault · locale · nessun servizio cloud</p>
      </div>
    </Drawer>
  );
}

function Topbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [search, setSearch] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (location.pathname === '/collezione') {
      const params = new URLSearchParams(location.search);
      setSearch(params.get('q') ?? '');
    }
  }, [location.pathname, location.search]);

  return (
    <>
      <header className="print-no-print sticky top-0 z-30 border-b border-line/70 bg-canvas/85 backdrop-blur-lg">
        <OfflineBanner />
        <div className="flex h-14 items-center gap-3 px-4 sm:h-16 sm:px-6 lg:px-8">
          <div className="lg:hidden">
            <Brand compact={false} />
          </div>
          <div className="ml-auto hidden w-full max-w-md items-center gap-2 md:flex">
            <form
              className="relative w-full"
              onSubmit={(event) => {
                event.preventDefault();
                navigate(`/collezione${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ''}`);
              }}
            >
              <Input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('collection.searchPlaceholder')}
                className="h-9 bg-surface/70 pl-9"
                aria-label={t('common.search')}
              />
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            </form>
          </div>
          <div className="flex items-center gap-1 md:ml-2">
            <Link
              to="/collezione"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:bg-line/40 hover:text-ink md:hidden"
              aria-label={t('common.search')}
            >
              <Search className="h-4 w-4" />
            </Link>
            <ThemeToggle />
            <Link
              to="/aggiungi"
              className="ml-1 hidden h-9 items-center gap-1.5 rounded-xl bg-accent px-3 text-[12px] font-semibold text-accent-ink sm:inline-flex"
            >
              <Plus className="h-3.5 w-3.5" />
              {t('common.add')}
            </Link>
          </div>
        </div>
      </header>

      <nav
        className="print-no-print fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card/95 backdrop-blur-lg lg:hidden safe-bottom"
        aria-label="Navigazione mobile"
      >
        <div className="grid grid-cols-5 items-end px-2 pb-1 pt-1.5">
          {[
            { to: '/', icon: LayoutDashboard, label: t('nav.dashboard'), end: true },
            { to: '/collezione', icon: Shirt, label: t('nav.collectionShort') },
          ].map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-0.5 rounded-lg py-1 text-[9px] font-medium',
                  isActive ? 'text-accent' : 'text-muted',
                )
              }
            >
              <item.icon className="h-[19px] w-[19px]" />
              {item.label}
            </NavLink>
          ))}
          <Link to="/aggiungi" className="flex flex-col items-center" aria-label={t('nav.add')}>
            <span className="-mt-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-ink shadow-[0_8px_24px_-8px_rgb(var(--c-accent)/.8)]">
              <Plus className="h-6 w-6" />
            </span>
            <span className="mt-0.5 text-[9px] font-medium text-accent">{t('common.add')}</span>
          </Link>
          {[{ to: '/posizioni', icon: MapPin, label: t('nav.locationsShort') }].map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-0.5 rounded-lg py-1 text-[9px] font-medium',
                  isActive ? 'text-accent' : 'text-muted',
                )
              }
            >
              <item.icon className="h-[19px] w-[19px]" />
              {item.label}
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className="flex flex-col items-center gap-0.5 rounded-lg py-1 text-[9px] font-medium text-muted"
          >
            <Menu className="h-[19px] w-[19px]" />
            {t('nav.more')}
          </button>
        </div>
      </nav>
      <MobileMoreMenu open={moreOpen} onClose={() => setMoreOpen(false)} />
    </>
  );
}

export function AppShell() {
  const location = useLocation();
  const [mobileMenu, setMobileMenu] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [location.pathname]);

  useEffect(() => {
    setMobileMenu(false);
  }, [location.pathname]);

  return (
    <div className="min-h-full bg-canvas">
      <aside className="print-no-print fixed inset-y-0 left-0 z-40 hidden w-[248px] border-r border-line bg-card lg:block">
        <SidebarContent />
      </aside>
      <button
        type="button"
        onClick={() => setMobileMenu(true)}
        className="fixed left-3 top-3 z-40 hidden"
        aria-label={t('nav.menu')}
      >
        <Menu />
      </button>
      <div className="print-shell-content lg:pl-[248px]">
        <Topbar />
        <main className="kv-container print-shell-main pb-28 pt-5 sm:pt-7 lg:pb-16">
          <Outlet />
        </main>
      </div>
      <Drawer
        open={mobileMenu}
        onClose={() => setMobileMenu(false)}
        title={t('nav.menu')}
        side="left"
        className="print-no-print"
      >
        <div className="-mx-5 -my-5 h-[calc(100dvh-4rem)]">
          <SidebarContent onNavigate={() => setMobileMenu(false)} />
        </div>
      </Drawer>
    </div>
  );
}

export function Breadcrumb({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Percorso" className="mb-3 flex flex-wrap items-center gap-1 text-[11px] text-muted">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`} className="inline-flex items-center gap-1">
          {index > 0 ? <ChevronRight className="h-3 w-3 opacity-60" /> : null}
          {item.to ? (
            <Link to={item.to} className="hover:text-ink">
              {item.label}
            </Link>
          ) : (
            <span className="text-ink/80">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
