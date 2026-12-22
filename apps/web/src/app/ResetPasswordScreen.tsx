import { useState, type FormEvent } from 'react';
import { Loader2, KeyRound } from 'lucide-react';
import { supabase } from '@/services/supabase';

/**
 * Shown when the user arrives from a password-reset email link
 * (Supabase emits PASSWORD_RECOVERY). On success every session is
 * signed out everywhere, matching the F-12 behaviour in the zip track.
 */
export default function ResetPasswordScreen({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Choose a password of at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      // A reset proves a fresh sign-in is needed everywhere else too.
      await supabase.auth.signOut({ scope: 'global' }).catch(() => undefined);
      onDone();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong. Please try again.';
      setError(
        /expired|invalid|token/i.test(message)
          ? 'This reset link has expired or already been used. Request a new one from the sign-in screen.'
          : message,
      );
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm animate-fade-up">
        <div className="mb-8 flex items-center justify-center">
          <p className="font-display text-4xl uppercase leading-none tracking-tight text-charcoal-900">
            MyDay<span className="text-charcoal-400">.</span>
          </p>
        </div>

        <div className="card p-6 sm:p-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center border border-line bg-sage-100">
            <KeyRound className="h-6 w-6 text-sage-600" />
          </div>
          <h1 className="text-center text-xl uppercase text-charcoal-900">Set a new password</h1>
          <p className="mt-1.5 text-center text-sm text-charcoal-600">
            Choose a new password for your account. You&apos;ll be signed out everywhere and can sign in with it.
          </p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label className="label" htmlFor="reset-new">New password</label>
              <input
                id="reset-new"
                className="input"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                autoFocus
              />
            </div>
            <div>
              <label className="label" htmlFor="reset-confirm">Confirm new password</label>
              <input
                id="reset-confirm"
                className="input"
                type="password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Repeat the new password"
                autoComplete="new-password"
              />
            </div>
            {error && (
              <p className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>
            )}
            <button type="submit" className="btn-primary w-full" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Save new password
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
