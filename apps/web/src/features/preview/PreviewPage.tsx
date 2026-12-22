import { ArrowRight, BookOpen, CheckSquare, Github, HeartPulse, ListTodo, MoonStar, NotebookPen, Sun, TrendingUp, Wallet } from 'lucide-react';

/**
 * Public, no-login preview of MyDay (also the stable target for the
 * myday.is-a.dev root-subdomain review — reviewers must be able to see
 * the project without an account). Deliberately contains NO auth, NO
 * data fetching and NO Supabase calls: static display content only,
 * embedding the wireframe pages as a gallery of the core screens.
 */
const SCREENS = [
  { src: '/wireframes/today.html', title: 'Today dashboard', blurb: 'Priorities, tasks, activities timeline, money snapshot, journal and reflection — all on one calm screen.' },
  { src: '/wireframes/tasks.html', title: 'Plan (tasks)', blurb: 'Today / Upcoming / All / Completed with carried-over tasks you can reschedule kindly, never shame.' },
  { src: '/wireframes/quick-add.html', title: 'Quick add', blurb: 'One tap from anywhere: expense by default with the amount focused — a few seconds, done.' },
  { src: '/wireframes/money-overview.html', title: 'Money overview', blurb: 'Income, expenses and net for the month, category spending bars and month-over-month comparison.' },
  { src: '/wireframes/add-transaction.html', title: 'Add transaction', blurb: 'Expense, income and transfers (labelled as neither income nor expense), with account, category and note.' },
  { src: '/wireframes/journal.html', title: 'Journal', blurb: 'Free-writing first, autosaves on-device and syncs — guided sections stay optional and collapsed.' },
];

const FEATURES = [
  { icon: <Sun className="h-5 w-5" />, title: 'Daily timeline', text: 'Activities on a vertical timeline with completion circles — planned vs done at a glance.' },
  { icon: <ListTodo className="h-5 w-5" />, title: 'Kind task planning', text: 'Overdue tasks become “carried over” with one-tap reschedule — progress, never guilt.' },
  { icon: <Wallet className="h-5 w-5" />, title: 'Money awareness', text: 'Monthly balance gauge, category budgets and spending analytics per currency — no conversion faking.' },
  { icon: <TrendingUp className="h-5 w-5" />, title: 'Growth hub', text: 'Goals with milestones, habit streaks and completion analytics, plus life reports.' },
  { icon: <BookOpen className="h-5 w-5" />, title: 'Private journal', text: 'Daily entries with mood and guided sections; drafts save locally first, then sync — never silently lost.' },
  { icon: <MoonStar className="h-5 w-5" />, title: 'Evening reflection', text: 'A gentle prompt after hours that links straight into your journal.' },
];

export default function PreviewPage() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <p className="font-display text-2xl uppercase leading-none tracking-tight text-charcoal-900">
            MyDay<span className="text-charcoal-400">.</span>
          </p>
          <nav className="flex items-center gap-2 text-sm font-medium" aria-label="Preview actions">
            <a href="https://github.com/vunni-brian/MyDay" target="_blank" rel="noreferrer" className="btn-secondary px-3 py-2 text-xs">
              <Github className="h-4 w-4" /> Source code
            </a>
            <a href="/" className="btn-primary px-3 py-2 text-xs">
              Open the app <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
        <section className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-sage-600">Open-source personal life-management app</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-charcoal-900 sm:text-4xl">
            Your day, money and progress — understood together.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-charcoal-600">
            MyDay is a responsive web app (React + TypeScript + Tailwind, Supabase backend) that
            combines a daily planner with finance and personal growth in one calm interface.
            This page is a public preview — no account needed. The full app lives at the link above.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs font-medium text-charcoal-500">
            <span className="border border-line bg-raised px-3 py-1.5">React + Vite + TypeScript</span>
            <span className="border border-line bg-raised px-3 py-1.5">Supabase (Postgres + Auth + RLS)</span>
            <span className="border border-line bg-raised px-3 py-1.5">Responsive PWA · offline-capable</span>
            <span className="border border-line bg-raised px-3 py-1.5">Google + email sign-in</span>
          </div>
        </section>

        <section className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Features">
          {FEATURES.map((f) => (
            <article key={f.title} className="card p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sage-50 text-sage-600">{f.icon}</div>
              <h2 className="mt-3 text-sm font-semibold text-charcoal-900">{f.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-charcoal-500">{f.text}</p>
            </article>
          ))}
        </section>

        <section className="mt-16" aria-label="App screens">
          <h2 className="text-xl font-semibold tracking-tight text-charcoal-900">The core screens</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-charcoal-500">
            Live wireframe previews of each screen (embedded below — scroll inside a frame, or open it full-size).
          </p>
          <div className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {SCREENS.map((s) => (
              <figure key={s.src} className="card overflow-hidden">
                <iframe
                  title={`MyDay wireframe: ${s.title}`}
                  src={s.src}
                  className="h-[420px] w-full border-0 bg-white"
                  loading="lazy"
                />
                <figcaption className="border-t border-cream-200 px-5 py-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-charcoal-900">{s.title}</h3>
                    <a href={s.src} target="_blank" rel="noreferrer" className="shrink-0 text-xs font-medium text-sage-700 hover:text-sage-800">
                      Open full-size
                    </a>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-charcoal-500">{s.blurb}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className="card mt-16 p-6 sm:p-8" aria-label="Build details">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="flex items-center gap-2 text-base font-semibold text-charcoal-900">
                <NotebookPen className="h-5 w-5 text-sage-600" /> How it’s built
              </h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-charcoal-600">
                <li>Feature-based React app (dashboard, activities, finance, tasks, journal, goals, habits, reports, settings)</li>
                <li>Supabase Postgres with per-user Row Level Security; email + Google OAuth</li>
                <li>Responsive by breakpoint: bottom tabs on mobile, icon rail on tablets, full sidebar + multi-column grids on desktop</li>
                <li>Installable PWA with service-worker shell caching and an offline write queue (Quick-add works offline, syncs on reconnect)</li>
                <li>WhatsApp input prototype (Meta Cloud API webhook) for logging expenses/tasks from chat</li>
              </ul>
            </div>
            <div className="flex flex-col gap-2">
              <a href="https://github.com/vunni-brian/MyDay" target="_blank" rel="noreferrer" className="btn-primary">
                <Github className="h-4 w-4" /> View source on GitHub
              </a>
              <a href="/" className="btn-secondary justify-center">
                <CheckSquare className="h-4 w-4" /> Try the live app
              </a>
            </div>
          </div>
          <p className="mt-6 flex items-center gap-1.5 border-t border-cream-200 pt-4 text-xs text-charcoal-400">
            <HeartPulse className="h-3.5 w-3.5" /> Built as an open-source project · Non-commercial · Your data stays private to your account
          </p>
        </section>
      </main>

      <footer className="border-t border-cream-200 py-6 text-center text-xs text-charcoal-400">
        MyDay · Today · Plan · Money · Journal · Growth
      </footer>
    </div>
  );
}
