import type { PageKey } from '@/app/router/navigation';
import { useAuth } from '@/app/providers/AuthProvider';
import {
  BarChart3, CalendarClock, CalendarDays, ChevronRight, LogOut, Repeat, Settings, Target,
} from 'lucide-react';
import type { ReactNode } from 'react';

export const MORE_ITEMS: { key: PageKey; label: string; hint: string; icon: ReactNode }[] = [
  { key: 'myday', label: 'Schedule', hint: 'Day-by-day activities', icon: <CalendarClock className="h-5 w-5" /> },
  { key: 'calendar', label: 'Calendar', hint: 'Events by month', icon: <CalendarDays className="h-5 w-5" /> },
  { key: 'goals', label: 'Goals', hint: 'Milestones and progress', icon: <Target className="h-5 w-5" /> },
  { key: 'habits', label: 'Habits', hint: 'Weekly check-ins and streaks', icon: <Repeat className="h-5 w-5" /> },
  { key: 'reports', label: 'Reports', hint: 'Money and life summary', icon: <BarChart3 className="h-5 w-5" /> },
  { key: 'settings', label: 'Settings', hint: 'Profile, currency and export', icon: <Settings className="h-5 w-5" /> },
];

export default function MorePage({ onNavigate }: { onNavigate: (p: PageKey) => void }) {
  const { profile, user, signOut } = useAuth();
  const name = profile?.full_name || user?.email || 'Account';

  return (
    <div className="animate-fade-up mx-auto w-full max-w-2xl">
      <h1 className="mb-1 text-xl font-semibold tracking-tight text-charcoal-900">More</h1>
      <p className="mb-5 text-sm text-charcoal-400">{name}</p>

      <nav className="card overflow-hidden" aria-label="More sections">
        <ul className="divide-y divide-cream-200">
          {MORE_ITEMS.map((item) => (
            <li key={item.key}>
              <button
                onClick={() => onNavigate(item.key)}
                className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-cream-50"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sage-50 text-sage-600">
                  {item.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-charcoal-900">{item.label}</span>
                  <span className="block text-xs text-charcoal-400">{item.hint}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-charcoal-300" />
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <button
        onClick={() => signOut()}
        className="mt-4 flex w-full items-center gap-3 rounded-2xl border border-red-100 bg-red-50/60 px-5 py-3.5 text-left text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
      >
        <LogOut className="h-4 w-4" />
        Sign out
      </button>
      <p className="mt-3 text-center text-[11px] text-charcoal-300">MyDay · Today · Plan · Money · Journal</p>
    </div>
  );
}
