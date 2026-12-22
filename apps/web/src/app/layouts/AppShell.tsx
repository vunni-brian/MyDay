import { useEffect, useState, type ReactNode } from 'react';
import {
  BookOpen, CheckSquare, LayoutGrid, LogOut, Moon, PanelLeftClose, PanelLeftOpen, Plus, Settings, Sun, Wallet,
} from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import type { PageKey } from '@/app/router/navigation';
import QuickAdd from '@/components/shared/QuickAdd';
import type { TransactionFormKind } from '@/features/finance/TransactionForm';
import { MORE_ITEMS } from '@/app/MorePage';
import { useTheme } from '@/hooks/useTheme';

/** Primary navigation from the wireframes: Today / Plan / Money / Journal / More. */
const PRIMARY_ITEMS: { key: PageKey; label: string; icon: ReactNode }[] = [
  { key: 'today', label: 'Today', icon: <Sun className="h-[18px] w-[18px]" /> },
  { key: 'plan', label: 'Plan', icon: <CheckSquare className="h-[18px] w-[18px]" /> },
  { key: 'money', label: 'Money', icon: <Wallet className="h-[18px] w-[18px]" /> },
  { key: 'journal', label: 'Journal', icon: <BookOpen className="h-[18px] w-[18px]" /> },
  { key: 'more', label: 'More', icon: <LayoutGrid className="h-[18px] w-[18px]" /> },
];

const PRIMARY_KEYS: PageKey[] = ['today', 'plan', 'money', 'journal', 'more'];

const PAGE_TITLES: Partial<Record<PageKey, string>> = {
  myday: 'Schedule',
  growth: 'Growth',
  calendar: 'Calendar',
  goals: 'Goals',
  habits: 'Habits',
  reports: 'Reports',
  settings: 'Settings',
};

function Wordmark({ compact = false }: { compact?: boolean }) {
  return compact ? (
    <img src="/favicon.svg" alt="" className="h-9 w-9" />
  ) : (
    <img src="/logo.png" alt="MyDay" className="h-10 w-auto" />
  );
}

export default function AppShell({
  page,
  onNavigate,
  onDataSaved,
  onOpenFullTransaction,
  children,
}: {
  page: PageKey;
  onNavigate: (p: PageKey) => void;
  onDataSaved: () => void;
  onOpenFullTransaction: (kind: TransactionFormKind) => void;
  children: ReactNode;
}) {
  const { profile, user, signOut } = useAuth();
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const { dark, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('myday:sidebar') === 'collapsed';
    } catch {
      return false;
    }
  });
  const [menu, setMenu] = useState<'side' | 'top' | null>(null);
  const wide = !collapsed; // labels show from lg up unless collapsed

  useEffect(() => {
    try {
      localStorage.setItem('myday:sidebar', collapsed ? 'collapsed' : 'open');
    } catch {
      /* preference only */
    }
  }, [collapsed]);

  useEffect(() => setMenu(null), [page]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null);
      const target = e.target instanceof HTMLElement ? e.target : null;
      const typing = target?.closest('input, textarea, select, [contenteditable="true"]');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b' && !typing) {
        e.preventDefault();
        setCollapsed((c) => !c);
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (!(e.target instanceof HTMLElement) || !e.target.closest('[data-account-menu]')) setMenu(null);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, []);

  // Pages (e.g. the Today drop-zone / ⊕ button) can open Quick-add by
  // dispatching this event instead of threading props through the shell.
  useEffect(() => {
    const open = () => setQuickAddOpen(true);
    window.addEventListener('myday:quick-add', open);
    return () => window.removeEventListener('myday:quick-add', open);
  }, []);

  const name = profile?.full_name?.trim() || user?.email || 'Account';
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const isMoreActive = !PRIMARY_KEYS.includes(page) || page === 'more';
  const showQuickAddFab = page !== 'journal' && !quickAddOpen;

  const navButton = (item: { key: PageKey; label: string; icon: ReactNode }, active: boolean) => (
    <button
      key={item.key}
      onClick={() => onNavigate(item.key)}
      title={item.label}
      aria-label={item.label}
      aria-current={active ? 'page' : undefined}
      className={`flex w-full items-center justify-center gap-3 px-3 py-2 text-sm font-semibold transition-colors duration-150 ${wide ? 'lg:justify-start' : ''} ${
        active
          ? 'bg-primary text-primary-foreground shadow-[4px_4px_0_0_rgb(var(--offset))]'
          : 'text-charcoal-600 hover:bg-cream-200 hover:text-charcoal-900'
      }`}
    >
      {item.icon}
      <span className={wide ? 'hidden truncate lg:inline' : 'hidden'}>{item.label}</span>
    </button>
  );

  const menuItem =
    'flex w-full items-center gap-3 px-3 py-2 text-left text-sm font-semibold text-charcoal-600 hover:bg-cream-200 hover:text-charcoal-900';

  const accountMenu = (place: 'side' | 'top') =>
    menu === place && (
      <div
        className={`absolute z-40 w-56 border border-line bg-raised p-1 shadow-[4px_4px_0_0_rgb(var(--offset))] ${
          place === 'side' ? 'bottom-full left-0 mb-2' : 'right-0 top-full mt-2'
        }`}
      >
        <div className="border-b border-line px-3 py-2">
          <p className="truncate text-sm font-semibold text-charcoal-900">{name}</p>
          {user?.email && user.email !== name && <p className="truncate text-xs text-charcoal-500">{user.email}</p>}
        </div>
        <button
          className={menuItem}
          onClick={() => {
            setMenu(null);
            onNavigate('settings');
          }}
        >
          <Settings className="h-4 w-4" /> Settings
        </button>
        <button className={menuItem} onClick={toggleTheme} aria-pressed={dark}>
          {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />} {dark ? 'Light theme' : 'Dark theme'}
        </button>
        <button className={menuItem} onClick={() => signOut()}>
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </div>
    );

  const avatar = (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center bg-primary font-display text-xs text-primary-foreground">
      {initials || '?'}
    </span>
  );

  return (
    <div className="min-h-screen">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Skip to content
      </a>
      {/* Sidebar: icon rail on tablets (md), full labels from lg up.
          Square blocks on the grid canvas; the active item is a black
          block with a hard offset shadow, like the Focus Time widget. */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden w-[76px] flex-col border-r border-line bg-raised/90 px-2 py-4 backdrop-blur-md transition-[width] duration-200 motion-reduce:transition-none md:flex ${
          wide ? 'lg:w-52 lg:px-3' : ''
        }`}
      >
        <button
          onClick={() => onNavigate('today')}
          className={`flex items-center justify-center px-2 ${wide ? 'lg:justify-start' : ''}`}
          aria-label="MyDay home"
        >
          <span className={wide ? 'lg:hidden' : ''}>
            <Wordmark compact />
          </span>
          <span className={wide ? 'hidden lg:block' : 'hidden'}>
            <Wordmark />
          </span>
        </button>

        <nav className="mt-5 flex flex-col gap-0.5" aria-label="Primary">
          {PRIMARY_ITEMS.filter((i) => i.key !== 'more').map((item) => navButton(item, page === item.key))}
        </nav>

        <div className="mt-5 min-h-0 flex-1 overflow-y-auto pr-1">
          <p className={`hidden px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-charcoal-400 ${wide ? 'lg:block' : ''}`}>More</p>
          <nav className="flex flex-col gap-0.5" aria-label="More sections">
            {MORE_ITEMS.filter((i) => i.key !== 'settings').map((item) => navButton(item, page === item.key))}
          </nav>
        </div>

        <div className="border-t border-line pt-2">
          <button
            onClick={() => setCollapsed((c) => !c)}
            title={`${collapsed ? 'Expand' : 'Collapse'} sidebar (Ctrl/⌘ B)`}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={wide}
            className={`hidden w-full items-center justify-center gap-3 px-3 py-2 text-sm font-semibold text-charcoal-500 hover:bg-cream-200 hover:text-charcoal-900 lg:flex ${
              wide ? 'lg:justify-start' : ''
            }`}
          >
            {collapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <PanelLeftClose className="h-[18px] w-[18px]" />}
            {wide && <span>Collapse</span>}
          </button>
          <div className="relative mt-1" data-account-menu>
            {accountMenu('side')}
            <button
              onClick={() => setMenu((m) => (m === 'side' ? null : 'side'))}
              aria-label="Account menu"
              aria-haspopup="menu"
              aria-expanded={menu === 'side'}
              className={`flex w-full items-center justify-center gap-2.5 p-1.5 hover:bg-cream-200 ${wide ? 'lg:justify-start' : ''}`}
            >
              {avatar}
              <span className={wide ? 'hidden truncate text-sm font-semibold text-charcoal-900 lg:block' : 'hidden'}>{name}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-raised/90 px-4 py-3 backdrop-blur-md md:hidden">
        <button onClick={() => onNavigate('today')} className="flex items-center" aria-label="MyDay home">
          <Wordmark />
        </button>
        <span className="flex items-center gap-1">
          <button
            onClick={toggleTheme}
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-pressed={dark}
            className="flex h-9 w-9 items-center justify-center border border-line text-charcoal-600 transition-colors hover:bg-cream-200 hover:text-charcoal-900"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <span className="relative" data-account-menu>
            <button
              className="flex"
              onClick={() => setMenu((m) => (m === 'top' ? null : 'top'))}
              aria-label="Account menu"
              aria-haspopup="menu"
              aria-expanded={menu === 'top'}
            >
              {avatar}
            </button>
            {accountMenu('top')}
          </span>
        </span>
      </header>

      {/* Content — primary screens render their own app-bar header (per wireframe) */}
      <main
        id="main-content"
        className={`px-4 pb-28 pt-6 transition-[margin] duration-200 motion-reduce:transition-none md:ml-[76px] md:px-8 md:pb-12 ${
          wide ? 'lg:ml-52' : ''
        }`}
      >
        <div className="mx-auto max-w-6xl">
          {!PRIMARY_KEYS.includes(page) && PAGE_TITLES[page] && (
            <h1 className="mb-6 font-display text-4xl uppercase leading-none tracking-tight text-charcoal-900 md:text-5xl">{PAGE_TITLES[page]}</h1>
          )}
          {children}
        </div>
      </main>

      {/* Mobile bottom tabs — Today / Plan / Money / Journal / More */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-raised/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden" aria-label="Primary">
        {PRIMARY_ITEMS.map((item) => {
          const active = item.key === 'more' ? isMoreActive : page === item.key;
          return (
            <button
              key={item.key}
              onClick={() => onNavigate(item.key)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] transition-colors ${
                active ? 'bg-cream-200 font-bold text-charcoal-900' : 'font-medium text-charcoal-400'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Global quick-add FAB — a square ⊕ block with a hard offset shadow.
          The journal editor stays FAB-free, as in the wireframe. */}
      {showQuickAddFab && (
        <button
          onClick={() => setQuickAddOpen(true)}
          aria-label="Quick add"
          className="fixed bottom-24 right-4 z-40 flex h-[52px] w-[52px] items-center justify-center border border-primary bg-primary text-primary-foreground shadow-[6px_6px_0_0_rgb(var(--offset-strong))] transition-transform hover:-translate-x-px hover:-translate-y-px active:translate-x-0.5 active:translate-y-0.5 md:bottom-8 md:right-8"
        >
          <Plus className="h-6 w-6" strokeWidth={1.75} />
        </button>
      )}

      <QuickAdd
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        onSaved={onDataSaved}
        onGoToMoney={() => onNavigate('money')}
        onOpenFullTransaction={(kind) => {
          setQuickAddOpen(false);
          onOpenFullTransaction(kind);
        }}
      />
    </div>
  );
}
