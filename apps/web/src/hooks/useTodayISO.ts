import { useState } from 'react';
import { todayISO } from '@/lib/format';

/** Today's date as an ISO string, captured once per mount. */
export function useTodayISO(): string {
  const [today] = useState(todayISO);
  return today;
}
