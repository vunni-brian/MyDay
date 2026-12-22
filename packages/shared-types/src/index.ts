export type Priority = 'low' | 'medium' | 'high';
export type TaskStatus = 'todo' | 'done';
export type ActivityStatus = 'planned' | 'done';
export type AccountType = 'cash' | 'mobile_money' | 'bank' | 'other';
export type TxKind = 'income' | 'expense';

export interface Profile {
  id: string;
  full_name: string;
  avatar_url: string | null;
}

export interface UserSettings {
  id: string;
  currency: string;
  timezone: string;
  calendar_feed_token?: string | null;
}

export interface Activity {
  id: string;
  title: string;
  notes: string;
  activity_date: string;
  start_time: string | null;
  end_time: string | null;
  status: ActivityStatus;
  created_at: string;
}

export interface Task {
  id: string;
  title: string;
  notes: string;
  due_date: string | null;
  priority: Priority;
  status: TaskStatus;
  completed_at: string | null;
  created_at: string;
}

export interface JournalEntry {
  id: string;
  entry_date: string;
  title: string;
  content: string;
  mood: string | null;
  created_at: string;
  updated_at?: string;
}

export interface FinancialAccount {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  opening_balance: number;
  archived: boolean;
  created_at: string;
}

export interface Transaction {
  id: string;
  account_id: string;
  kind: TxKind;
  amount: number;
  currency: string;
  category: string;
  description: string;
  occurred_on: string;
  created_at: string;
}

export type ProgressMode = 'auto' | 'manual';

export interface Goal {
  id: string;
  title: string;
  description: string;
  target_date: string | null;
  progress_mode: ProgressMode;
  manual_progress: number;
  archived: boolean;
  created_at: string;
}

export interface GoalMilestone {
  id: string;
  goal_id: string;
  title: string;
  done: boolean;
  done_at: string | null;
}

export interface Habit {
  id: string;
  name: string;
  weekly_target: number;
  archived: boolean;
  created_at: string;
}

export interface HabitLog {
  id: string;
  habit_id: string;
  log_date: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  notes: string;
  event_date: string;
  start_time: string | null;
  end_time: string | null;
}

export interface AccountWithBalance extends FinancialAccount {
  balance: number;
  transactionCount: number;
}

export interface CategoryBudget {
  id: string;
  user_id: string;
  category: string;
  month_key: string; // 'yyyy-mm'
  amount: number;
  currency: string;
  created_at: string;
  updated_at?: string;
}

export interface AccountDeletionRequest {
  id: string;
  user_id: string;
  email: string;
  status: 'pending' | 'cancelled';
  scheduled_for: string;
  created_at: string;
  updated_at?: string;
}
