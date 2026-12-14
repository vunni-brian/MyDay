import { useState } from 'react';
import { SegTabs } from '@/components/ui';
import GoalsPage from '@/features/goals/GoalsPage';
import HabitsPage from '@/features/habits/HabitsPage';
import ReportsPage from '@/features/reports/ReportsPage';

type GrowthTab = 'goals' | 'habits' | 'reports';

/**
 * Growth hub (hybrid direction): goals, habit streaks and progress
 * reports in one place, under "More". The screens themselves are the
 * existing feature pages, reused as-is.
 */
export default function GrowthPage() {
  const [tab, setTab] = useState<GrowthTab>('goals');

  return (
    <div className="animate-fade-up mx-auto w-full max-w-3xl lg:max-w-5xl">
      <SegTabs
        ariaLabel="Growth sections"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'goals', label: 'Goals' },
          { value: 'habits', label: 'Habits' },
          { value: 'reports', label: 'Reports' },
        ]}
      />
      <div className="mt-5" key={tab}>
        {tab === 'goals' && <GoalsPage />}
        {tab === 'habits' && <HabitsPage />}
        {tab === 'reports' && <ReportsPage />}
      </div>
    </div>
  );
}
