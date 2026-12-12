import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/app/providers/AuthProvider';
import { supabase } from '@/services/supabase';
import type { AccountDeletionRequest } from '@/types';
import { formatDate } from '@/lib/format';
import { Loader2, ShieldAlert } from 'lucide-react';
import ExportData from '@/features/settings/ExportData';

export default function SettingsPage() {
  const { profile, settings, updateProfile, updateSettings } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [currency, setCurrency] = useState(settings?.currency ?? 'UGX');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setSaved(false);
    await updateProfile({ full_name: fullName.trim() });
    await updateSettings({ currency });
    setBusy(false);
    setSaved(true);
  }

  return (
    <div className="animate-fade-up max-w-xl space-y-6">
      <section className="card p-6">
        <h3 className="text-sm font-semibold text-charcoal-900">Your profile</h3>
        <form onSubmit={submit} className="mt-4 space-y-4">
          <div>
            <label className="label" htmlFor="s-name">Display name</label>
            <input id="s-name" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your name" />
          </div>
          <div>
            <label className="label" htmlFor="s-currency">Default currency</label>
            <select id="s-currency" className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              <option value="UGX">UGX — Ugandan Shilling</option>
              <option value="USD">USD — US Dollar</option>
              <option value="EUR">EUR — Euro</option>
              <option value="GBP">GBP — British Pound</option>
              <option value="KES">KES — Kenyan Shilling</option>
            </select>
          </div>
          <div className="flex items-center gap-3">
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Save changes
            </button>
            {saved && <span className="text-sm text-sage-600">Saved.</span>}
          </div>
        </form>
      </section>

      <SecuritySection />

      <section className="card p-6">
        <h3 className="text-sm font-semibold text-charcoal-900">Privacy</h3>
        <p className="mt-2 text-sm leading-relaxed text-charcoal-600">
          Everything you record in MyDay — journal entries, activities, tasks and money — is
          private to your account. Nothing is shared with anyone unless you explicitly choose to
          share it later.
        </p>
      </section>

      <ExportData />
    </div>
  );
}

const DELETION_TABLE_MISSING_HINT =
  "Account deletion requests aren't enabled yet. Apply migration 20261212120000_account_deletion_requests.sql in Supabase, then try again.";

function SecuritySection() {
  const { user, session, signOut, signOutEverywhere } = useAuth();

  // Change password
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwDone, setPwDone] = useState(false);

  // Email verification
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  // Sessions
  const [everywhereBusy, setEverywhereBusy] = useState(false);

  // Account deletion
  const [pendingDeletion, setPendingDeletion] = useState<AccountDeletionRequest | null>(null);
  const [deletionLoaded, setDeletionLoaded] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deletePw, setDeletePw] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const email = user?.email ?? '';
  const emailVerified = Boolean(user?.email_confirmed_at);
  const sessionExpiresAt = session?.expires_at ? new Date(session.expires_at * 1000) : null;

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data, error } = await supabase
        .from('account_deletion_requests')
        .select('*')
        .eq('user_id', user.id)
        .eq('status', 'pending')
        .maybeSingle();
      if (!error && data) setPendingDeletion(data as AccountDeletionRequest);
      setDeletionLoaded(true);
    })();
  }, [user]);

  async function reauthenticate(password: string): Promise<boolean> {
    if (!email) return false;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return !error;
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPwError(null);
    setPwDone(false);
    if (newPw.length < 8) {
      setPwError('Choose a new password of at least 8 characters.');
      return;
    }
    if (newPw !== confirmPw) {
      setPwError('The two new passwords do not match.');
      return;
    }
    if (newPw === currentPw) {
      setPwError('Choose a password different from your current one.');
      return;
    }
    setPwBusy(true);
    try {
      if (!(await reauthenticate(currentPw))) {
        setPwError('Your current password is incorrect.');
        return;
      }
      const { error } = await supabase.auth.updateUser({ password: newPw });
      if (error) throw error;
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      setPwDone(true);
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Could not change your password. Please try again.');
    } finally {
      setPwBusy(false);
    }
  }

  async function resendVerification() {
    setVerifyBusy(true);
    setVerifyMsg(null);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: `${window.location.origin}/?mode=signed-in` },
    });
    setVerifyBusy(false);
    setVerifyMsg(error ? error.message : 'Confirmation email sent — check your inbox.');
  }

  async function signOutAll() {
    setEverywhereBusy(true);
    await signOutEverywhere();
    setEverywhereBusy(false);
  }

  async function scheduleDeletion(e: FormEvent) {
    e.preventDefault();
    setDeleteError(null);
    setDeleteBusy(true);
    try {
      if (!user || !(await reauthenticate(deletePw))) {
        setDeleteError('Your password is incorrect.');
        return;
      }
      const { data, error } = await supabase
        .from('account_deletion_requests')
        .insert({ user_id: user.id, email })
        .select()
        .maybeSingle();
      if (error) {
        setDeleteError(
          /account_deletion_requests|schema cache|42P01|PGRST205/i.test(error.message)
            ? DELETION_TABLE_MISSING_HINT
            : error.message,
        );
        return;
      }
      setPendingDeletion(data as AccountDeletionRequest);
      setDeletePw('');
      setConfirmingDelete(false);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not schedule deletion. Please try again.');
    } finally {
      setDeleteBusy(false);
    }
  }

  async function cancelDeletion() {
    if (!user || !pendingDeletion) return;
    setDeleteBusy(true);
    setDeleteError(null);
    const { error } = await supabase
      .from('account_deletion_requests')
      .update({ status: 'cancelled' })
      .eq('id', pendingDeletion.id)
      .eq('user_id', user.id);
    setDeleteBusy(false);
    if (error) {
      setDeleteError(/account_deletion_requests|schema cache/i.test(error.message) ? DELETION_TABLE_MISSING_HINT : error.message);
      return;
    }
    setPendingDeletion(null);
  }

  return (
    <section className="card p-6">
      <h3 className="text-sm font-semibold text-charcoal-900">Security</h3>

      {/* Email + verification */}
      <div className="mt-4 rounded-xl bg-cream-100 px-4 py-3">
        <p className="text-sm text-charcoal-800">
          <span className="font-medium">{email || 'Signed-in account'}</span>{' '}
          {emailVerified ? (
            <span className="rounded-full bg-sage-100 px-2 py-0.5 text-[11px] font-medium text-sage-700">Email verified</span>
          ) : (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">Not verified</span>
          )}
        </p>
        {!emailVerified && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <p className="text-xs text-charcoal-500">Verify your email to secure password resets.</p>
            <button type="button" onClick={resendVerification} disabled={verifyBusy} className="text-xs font-medium text-sage-700 hover:text-sage-800 disabled:opacity-50">
              {verifyBusy ? 'Sending…' : 'Resend confirmation email'}
            </button>
          </div>
        )}
        {verifyMsg && <p className="mt-1.5 text-xs text-charcoal-600">{verifyMsg}</p>}
      </div>

      {/* Change password */}
      <form onSubmit={changePassword} className="mt-5 space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-[0.07em] text-charcoal-400">Change password</h4>
        <div>
          <label className="label" htmlFor="sec-current">Current password</label>
          <input id="sec-current" className="input" type="password" required value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} autoComplete="current-password" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="sec-new">New password</label>
            <input id="sec-new" className="input" type="password" required minLength={8} value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" placeholder="At least 8 characters" />
          </div>
          <div>
            <label className="label" htmlFor="sec-confirm">Confirm new password</label>
            <input id="sec-confirm" className="input" type="password" required value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} autoComplete="new-password" />
          </div>
        </div>
        {pwError && <p className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{pwError}</p>}
        {pwDone && <p className="text-sm text-sage-700">Password changed. If you think someone else signed in, use “Sign out everywhere” below.</p>}
        <button type="submit" className="btn-secondary" disabled={pwBusy}>
          {pwBusy && <Loader2 className="h-4 w-4 animate-spin" />}
          Change password
        </button>
      </form>

      {/* Sessions */}
      <div className="mt-6 border-t border-cream-200 pt-5">
        <h4 className="text-xs font-bold uppercase tracking-[0.07em] text-charcoal-400">Signed-in sessions</h4>
        <p className="mt-2 text-sm text-charcoal-600">
          You are signed in on this device
          {sessionExpiresAt ? <> — this session runs until {formatDate(sessionExpiresAt.toISOString().slice(0, 10))}</> : ''}.
          Supabase keeps other devices signed in until they expire; “Sign out everywhere” ends all of them.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={() => signOut()} className="btn-secondary">Sign out of this device</button>
          <button onClick={signOutAll} disabled={everywhereBusy} className="btn-secondary">
            {everywhereBusy && <Loader2 className="h-4 w-4 animate-spin" />}
            Sign out everywhere
          </button>
        </div>
      </div>

      {/* Account deletion */}
      <div className="mt-6 rounded-xl border border-red-100 bg-red-50/50 p-4">
        <h4 className="flex items-center gap-1.5 text-sm font-semibold text-red-700">
          <ShieldAlert className="h-4 w-4" /> Delete account
        </h4>

        {!deletionLoaded ? (
          <p className="mt-2 text-sm text-charcoal-500">Checking deletion status…</p>
        ) : pendingDeletion ? (
          <>
            <p className="mt-2 text-sm leading-relaxed text-charcoal-700">
              Your account is scheduled for permanent deletion on{' '}
              <strong>{formatDate(pendingDeletion.scheduled_for.slice(0, 10))}</strong> (7-day grace period).
              Until then you can cancel and keep everything.
            </p>
            {deleteError && <p className="mt-2 text-sm text-red-600">{deleteError}</p>}
            <button onClick={cancelDeletion} disabled={deleteBusy} className="btn-secondary mt-3">
              {deleteBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              Cancel deletion
            </button>
          </>
        ) : confirmingDelete ? (
          <form onSubmit={scheduleDeletion} className="mt-3 space-y-3">
            <p className="text-sm leading-relaxed text-charcoal-700">
              This schedules permanent deletion of your account and all its data in 7 days. You can cancel
              any time before then from this page. Enter your password to confirm.
            </p>
            <div>
              <label className="label" htmlFor="sec-delete-pw">Your password</label>
              <input id="sec-delete-pw" className="input" type="password" required value={deletePw} onChange={(e) => setDeletePw(e.target.value)} autoComplete="current-password" autoFocus />
            </div>
            {deleteError && <p className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{deleteError}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={deleteBusy} className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50">
                {deleteBusy && <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />}
                Schedule deletion in 7 days
              </button>
              <button type="button" onClick={() => { setConfirmingDelete(false); setDeleteError(null); setDeletePw(''); }} className="btn-secondary" disabled={deleteBusy}>
                Keep my account
              </button>
            </div>
          </form>
        ) : (
          <>
            <p className="mt-2 text-sm leading-relaxed text-charcoal-700">
              Permanently delete your account and all its data. You get a 7-day grace period to cancel.
            </p>
            {deleteError && (
              <p className="mt-2 rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{deleteError}</p>
            )}
            <button onClick={() => { setConfirmingDelete(true); setDeleteError(null); }} className="mt-3 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-red-700">
              Delete my account
            </button>
          </>
        )}
      </div>
    </section>
  );
}
