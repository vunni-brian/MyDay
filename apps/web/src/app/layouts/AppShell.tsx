import { useState, type ReactNode } from 'react';
import {
  BookOpen, CheckSquare, LayoutGrid, LogOut, Plus, Settings, Sun, Wallet,
} from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import type { PageKey } from '@/app/router/navigation';
import QuickAdd from '@/components/shared/QuickAdd';
import type { TransactionFormKind } from '@/features/finance/TransactionForm';
import { MORE_ITEMS } from '@/app/MorePage';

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
      aria-current={active ? 'page' : undefined}
      className={`flex w-full items-center justify-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-200 lg:justify-start ${
        active ? 'bg-sage-100 text-sage-700' : 'text-charcoal-600 hover:bg-cream-100 hover:text-charcoal-900'
      }`}
    >
      {item.icon}
      <span className="hidden lg:inline">{item.label}</span>
    </button>
  );

  return (
    <div className="min-h-screen bg-cream-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-sage-600 focus:px-4 focus:py-2 focus:text-sm focus:text-white"
      >
        Skip to content
      </a>
      {/* Sidebar: icon rail on tablets (md), full labels from lg up */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[76px] flex-col border-r border-cream-300/70 bg-white px-2 py-6 md:flex lg:w-60 lg:px-4">
        <button onClick={() => onNavigate('today')} className="flex items-center justify-center px-2 lg:justify-start" aria-label="MyDay home">
          <img src="/favicon.svg" alt="" className="h-9 w-9 lg:hidden" />
          <img src="/logo.png" alt="MyDay" className="hidden h-10 w-auto lg:block" />
        </button>

        <nav className="mt-8 flex flex-col gap-1" aria-label="Primary">
          {PRIMARY_ITEMS.filter((i) => i.key !== 'more').map((item) => navButton(item, page === item.key))}
        </nav>

        <div className="mt-8 flex-1 overflow-y-auto">
          <p className="hidden px-3.5 pb-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-charcoal-400 lg:block">More</p>
          <nav className="flex flex-col gap-1" aria-label="More sections">
            {MORE_ITEMS.filter((i) => i.key !== 'settings').map((item) => navButton(item, page === item.key))}
          </nav>
        </div>

        <div className="border-t border-cream-200 pt-4">
          {navButton({ key: 'settings', label: 'Settings', icon: <Settings className="h-[18px] w-[18px]" /> }, page === 'settings')}
          <div className="flex items-center justify-center px-3.5 py-2 lg:justify-between">
            <span className="hidden truncate text-sm text-charcoal-600 lg:block">{name}</span>
            <button
              onClick={() => signOut()}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg p-1.5 text-charcoal-400 transition-colors hover:bg-cream-100 hover:text-charcoal-800"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-cream-300/70 bg-white/90 px-4 py-3 backdrop-blur md:hidden">
        <button onClick={() => onNavigate('today')} className="flex items-center" aria-label="MyDay home">
          <img src="/logo.png" alt="MyDay" className="h-9 w-auto" />
        </button>
        <button
          onClick={() => onNavigate('settings')}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-sage-100 text-xs font-bold text-sage-700"
          aria-label="Open settings"
        >
          {initials || '?'}
        </button>
      </header>

      {/* Content — primary screens render their own app-bar header (per wireframe) */}
      <main id="main-content" className="px-4 pb-28 pt-6 md:ml-[76px] md:px-8 md:pb-12 lg:ml-60">
        <div className="mx-auto max-w-5xl">
          {!PRIMARY_KEYS.includes(page) && PAGE_TITLES[page] && (
            <h1 className="mb-6 text-2xl font-semibold tracking-tight text-charcoal-900">{PAGE_TITLES[page]}</h1>
          )}
          {children}
        </div>
      </main>

      {/* Mobile bottom tabs — Today / Plan / Money / Journal / More */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-cream-300/70 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Primary">
        {PRIMARY_ITEMS.map((item) => {
          const active = item.key === 'more' ? isMoreActive : page === item.key;
          return (
            <button
              key={item.key}
              onClick={() => onNavigate(item.key)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors ${
                active ? 'text-sage-700' : 'text-charcoal-400'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Global quick-add FAB (the journal editor stays FAB-free, as in the wireframe) */}
      {showQuickAddFab && (
        <button
          onClick={() => setQuickAddOpen(true)}
          aria-label="Quick add"
          className="fixed bottom-24 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-sage-600 text-white shadow-lift transition-transform hover:scale-105 active:scale-95 md:bottom-6 md:right-6"
        >
          <Plus className="h-6 w-6" />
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
