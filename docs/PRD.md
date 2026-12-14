# MyDay — Product Requirements (summary)

MyDay is a personal life-management app: plan your day, keep tasks moving,
track money, journal privately, and build habits — in one calm place.

## Surfaces (as built, per the wireframes in `apps/web/public/wireframes/`)

Primary navigation: **Today · Plan · Money · Journal · More** (bottom tabs on
mobile, left sidebar on desktop).

| Screen | What it does today |
|---|---|
| Today | Greeting dashboard: priorities, tasks due today, activities (planned vs done), money snapshot (spent today / this month / net), upcoming week, latest journal entry, evening reflection prompt (after 18:00). Widgets are hideable/reorderable (saved on device); empty widgets show guidance, not zeros. |
| Plan | Tasks with Today / Upcoming / All / Completed views, search + priority filter, “carried over” overdue tasks with one-tap reschedule to today, task detail editing. |
| Money | Month overview (income / expenses / net), spending by category, month-over-month comparison, accounts with derived balances + reconcile, transaction list. Quick-add logs an expense in seconds; the full form adds income/transfer. Transfers are labelled and excluded from income/expense totals. |
| Journal | Editor-first daily journal: free writing with device autosave + sync status, optional mood and guided sections, attach-today shortcuts, history with search. |
| Quick add | Global `+` sheet: Expense (default, amount focused), Income, Task, Activity, Journal. |
| More | Schedule (day-by-day activities), Calendar, Goals, Habits, Reports, Settings (profile, currency, security, data export, sign out). |

## Accounts and privacy

Accounts are provided by Supabase Auth (email/password, confirmation and
password-reset emails, session management, change password, scheduled
account deletion with a 7-day grace period — see `docs/ACCOUNT-DELETION.md`).
All personal data is private to the signed-in user via Row Level Security.

## Direction (hybrid)

MyDay combines a Structured-style daily planner with Inveroos-style money
awareness in one place — the principle is connecting **time, money and
progress**: what did I accomplish today, where did my money go, am I
making progress? Adopted so far: vertical daily timeline + completion
circles on Today, a circular monthly-balance gauge on Money, a Growth hub
(Goals/Habits/Reports under More), and a rule-based daily briefing widget
(computed from the user's own data, no AI provider). Not yet: budgets,
investments, photo transactions, weekly calendar strip, light/dark theme
toggle, and a real LLM-backed AI coach.

## Responsive design

One responsive PWA, intentionally different experiences per size class
(not a shrunken desktop):

- **Mobile (320–767px):** single column, bottom tab bar, sticky top bar,
  compact timeline, global Quick-add sheet/FAB.
- **Tablet (768–1023px):** collapsible icon-rail sidebar (76px, labels
  from `lg`), touch targets ≥44px on primary toggles.
- **Desktop (1024px+):** full sidebar with logo + labels, Today widgets
  in a two-column grid, wider Plan/Money/Growth layouts, side-by-side
  Money panels.
- **Installable PWA:** manifest (192/512 icons), service worker app-shell
  caching, in-app install prompt (More tab; iOS hint text), offline queue
  for Quick-add + journal device drafts.
- **Accessibility:** skip-to-content link, labelled nav landmarks,
  `aria-current` states, focus-visible button styles, Escape dismissal
  on sheets/dialogs.

Deferred deliberately: dark-mode theming (needs a full design pass —
components use the light palette directly), camera/photo expense capture
(needs a Supabase Storage bucket + policies first), and swipe gestures.

## Not built yet

- AI coach (`features/ai-coach/` is reserved; no data leaves the app for AI).
- A standalone API product surface: `apps/api` currently serves only a health
  check; product data flows through Supabase. API modules under
  `apps/api/src/modules/` are placeholders for a future move.
- Native mobile apps: the web app is the client (PWA-capable).
- Deliberately deferred scope (from the original product intent): native apps,
  bank/mobile-money integrations, complex AI agents, social feeds,
  household/business finances, marketplace, and advanced billing.
