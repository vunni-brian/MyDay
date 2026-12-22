import { useState, type FormEvent } from 'react';
import { CalendarCheck, HeartPulse, Wallet, Loader2, CloudOff } from 'lucide-react';
import { supabase } from '@/services/supabase';

type Mode = 'signin' | 'signup' | 'forgot';

export default function AuthScreen() {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signedUp, setSignedUp] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resent, setResent] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/?mode=reset-password`,
        });
        if (error) throw error;
        setResetSent(true);
        return;
      }
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: `${window.location.origin}/?mode=signed-in`,
          },
        });
        if (error) throw error;
        setSignedUp(true);
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong. Please try again.';
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setError(null);
    setBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/?mode=signed-in` },
    });
    if (error) {
      setError(error.message);
      setBusy(false);
    }
    // On success the browser redirects to Google, then back with a session.
  }

  async function resend(kind: 'signup' | 'recovery') {
    setError(null);
    setBusy(true);
    try {
      const { error } = kind === 'signup'
        ? await supabase.auth.resend({
            type: 'signup',
            email: email.trim(),
            options: { emailRedirectTo: `${window.location.origin}/?mode=signed-in` },
          })
        : await supabase.auth.resetPasswordForEmail(email.trim(), {
            redirectTo: `${window.location.origin}/?mode=reset-password`,
          });
      if (error) throw error;
      setResent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (signedUp) {
    return (
      <Shell>
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center border border-line bg-sage-100">
            <CloudOff className="h-6 w-6 text-sage-600" />
          </div>
          <h2 className="text-xl font-semibold text-charcoal-900">Check your inbox</h2>
          <p className="mt-2 text-sm text-charcoal-600">
            We sent a confirmation link to <strong>{email}</strong>. Click it to activate your
            account, then sign in here.
          </p>
          {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
          {resent && <p className="mt-3 text-sm text-sage-700">Confirmation email resent.</p>}
          <div className="mt-6 flex flex-col gap-2">
            <button className="btn-secondary w-full" onClick={() => { setSignedUp(false); setMode('signin'); setResent(false); }}>
              Back to sign in
            </button>
            <button type="button" className="text-sm font-medium text-sage-700 hover:text-sage-800" disabled={busy} onClick={() => void resend('signup')}>
              Resend confirmation email
            </button>
          </div>
        </div>
      </Shell>
    );
  }

  if (mode === 'forgot') {
    return (
      <Shell>
        {resetSent ? (
          <div className="text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center border border-line bg-sage-100">
              <CloudOff className="h-6 w-6 text-sage-600" />
            </div>
            <h2 className="text-xl font-semibold text-charcoal-900">Check your inbox</h2>
            <p className="mt-2 text-sm text-charcoal-600">
              If an account exists for <strong>{email}</strong>, a password-reset link is on its way.
              It expires after a short time and works once.
            </p>
            {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
            {resent && <p className="mt-3 text-sm text-sage-700">Reset email sent again.</p>}
            <div className="mt-6 flex flex-col gap-2">
              <button className="btn-secondary w-full" onClick={() => { setMode('signin'); setResetSent(false); setResent(false); }}>
                Back to sign in
              </button>
              <button type="button" className="text-sm font-medium text-sage-700 hover:text-sage-800" disabled={busy} onClick={() => void resend('recovery')}>
                Resend reset email
              </button>
            </div>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-semibold tracking-tight text-charcoal-900">Reset your password</h1>
            <p className="mt-1.5 text-sm text-charcoal-600">
              Enter the email on your account and we&apos;ll send you a link to choose a new password.
            </p>
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="label" htmlFor="email">Email</label>
                <input
                  id="email"
                  className="input"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  autoFocus
                />
              </div>
              {error && (
                <p className="rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-700">{error}</p>
              )}
              <button type="submit" className="btn-primary w-full" disabled={busy}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Send reset link
              </button>
            </form>
            <p className="mt-5 text-center text-sm text-charcoal-600">
              <button type="button" className="font-medium text-sage-600 hover:text-sage-700" onClick={() => { setMode('signin'); setError(null); }}>
                Back to sign in
              </button>
            </p>
          </>
        )}
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 className="text-2xl font-semibold tracking-tight text-charcoal-900">
        {mode === 'signin' ? 'Welcome back' : 'Create your account'}
      </h1>
      <p className="mt-1.5 text-sm text-charcoal-600">
        {mode === 'signin'
          ? 'Your day, organised in one place.'
          : 'Start organising your life, one day at a time.'}
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        {mode === 'signup' && (
          <div>
            <label className="label" htmlFor="fullName">Your name</label>
            <input
              id="fullName"
              className="input"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Amina Nakato"
              autoComplete="name"
            />
          </div>
        )}
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input
            id="email"
            className="input"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
          />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input
            id="password"
            className="input"
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 6 characters"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
          />
          {mode === 'signin' && (
            <div className="mt-2 text-right">
              <button
                type="button"
                className="text-xs font-medium text-sage-700 hover:text-sage-800"
                onClick={() => { setMode('forgot'); setError(null); setResent(false); }}
              >
                Forgot password?
              </button>
            </div>
          )}
        </div>

        {error && (
          <p className="rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </p>
        )}

        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {mode === 'signin' ? 'Sign in' : 'Create account'}
        </button>
      </form>

      <div className="mt-5 flex items-center gap-3" aria-hidden>
        <span className="h-px flex-1 bg-cream-300" />
        <span className="text-xs text-charcoal-400">or continue with</span>
        <span className="h-px flex-1 bg-cream-300" />
      </div>
      <button type="button" onClick={handleGoogle} disabled={busy} className="btn-secondary mt-3 w-full">
        <span aria-hidden className="text-base font-bold leading-none text-[#4285F4]">G</span>
        Continue with Google
      </button>

      <p className="mt-5 text-center text-sm text-charcoal-600">
        {mode === 'signin' ? "New to MyDay? " : 'Already have an account? '}
        <button
          type="button"
          className="font-medium text-sage-600 hover:text-sage-700"
          onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null); }}
        >
          {mode === 'signin' ? 'Create an account' : 'Sign in'}
        </button>
      </p>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm animate-fade-up">
        <div className="mb-8 text-center">
          <p className="font-display text-5xl uppercase leading-none tracking-tight text-charcoal-900">
            MyDay<span className="text-charcoal-400">.</span>
          </p>
          <p className="mt-3 text-[11px] font-light uppercase tracking-[0.35em] text-charcoal-400">Your day, organised</p>
        </div>
        <div className="card p-6 sm:p-8">
          {children}
        </div>
        <div className="mt-6 grid grid-cols-3 gap-3 text-center">
          <Feature icon={<CalendarCheck className="h-4 w-4" />} label="Plan your day" />
          <Feature icon={<Wallet className="h-4 w-4" />} label="Track money" />
          <Feature icon={<HeartPulse className="h-4 w-4" />} label="Grow habits" />
        </div>
      </div>
    </div>
  );
}

function Feature({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5 bg-white/60 border border-cream-200 py-3">
      <span className="text-sage-600">{icon}</span>
      <span className="text-xs font-medium text-charcoal-600">{label}</span>
    </div>
  );
}
