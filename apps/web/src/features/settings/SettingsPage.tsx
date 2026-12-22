import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/app/providers/AuthProvider';
import { supabase } from '@/services/supabase';
import type { AccountDeletionRequest } from '@/types';
import { formatDate } from '@/lib/format';
import { CalendarDays, Check, Copy, Loader2, MessageCircle, Moon, RefreshCw, ShieldAlert, Sun } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import ExportData from '@/features/settings/ExportData';

const TABS = [
  ['profile', 'Profile'],
  ['security', 'Security'],
  ['whatsapp', 'WhatsApp'],
  ['data', 'Data & privacy'],
] as const;

export default function SettingsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('profile');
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
    <div className="animate-fade-up max-w-xl">
      <nav aria-label="Settings sections" className="mb-5 flex gap-1 overflow-x-auto border-b border-cream-300">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            aria-current={tab === key ? 'page' : undefined}
            className={`shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium ${
              tab === key ? 'border-charcoal-900 text-charcoal-900' : 'border-transparent text-charcoal-500 hover:text-charcoal-900'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* Sections stay mounted so typed input and pending codes survive switching tabs. */}
      <div className={tab === 'profile' ? 'space-y-5' : 'hidden'}>
      <section className="card p-5">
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

      <AppearanceSection />
      </div>

      <div className={tab === 'security' ? '' : 'hidden'}>
        <SecuritySection />
      </div>

      <div className={tab === 'whatsapp' ? '' : 'hidden'}>
        <WhatsAppSection />
      </div>

      <div className={tab === 'data' ? 'space-y-5' : 'hidden'}>
      <section className="card p-5">
        <h3 className="text-sm font-semibold text-charcoal-900">Privacy</h3>
        <p className="mt-2 text-sm leading-relaxed text-charcoal-600">
          Everything you record in MyDay — journal entries, activities, tasks and money — is
          private to your account. Nothing is shared with anyone unless you explicitly choose to
          share it later.
        </p>
      </section>

      <CalendarFeedSection />
      <ExportData />
      </div>
    </div>
  );
}

function newCalendarToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function CalendarFeedSection() {
  const { user, settings, refreshProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingRegenerate, setConfirmingRegenerate] = useState(false);

  const token = settings?.calendar_feed_token ?? null;
  const feedUrl = token ? `${window.location.origin}/api/calendar.ics?token=${token}` : null;

  async function saveToken(newToken: string) {
    if (!user) return;
    setBusy(true);
    setError(null);
    setCopied(false);
    const { error } = await supabase
      .from('user_settings')
      .update({ calendar_feed_token: newToken })
      .eq('id', user.id);
    setBusy(false);
    if (error) {
      setError(
        /calendar_feed_token|schema cache|42P01|PGRST205/i.test(error.message)
          ? "Calendar feeds aren't enabled yet — apply migration 20261222130000_calendar_feed_tokens.sql in Supabase first."
          : error.message,
      );
      return;
    }
    setConfirmingRegenerate(false);
    await refreshProfile();
  }

  async function copyFeedUrl() {
    if (!feedUrl) return;
    try {
      await navigator.clipboard.writeText(feedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy automatically — select the link and copy it manually.');
    }
  }

  return (
    <section className="card p-5">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-charcoal-900">
        <CalendarDays className="h-4 w-4 text-sage-600" /> Live calendar link
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-charcoal-600">
        Subscribe in Google Calendar, Apple Calendar or Outlook and every MyDay event stays in sync automatically.
      </p>

      {feedUrl ? (
        <>
          <div className="mt-4 flex gap-2">
            <input
              className="input min-w-0 flex-1 font-mono text-xs"
              readOnly
              value={feedUrl}
              aria-label="Calendar feed URL"
              onFocus={(e) => e.currentTarget.select()}
            />
            <button type="button" onClick={copyFeedUrl} className="btn-secondary shrink-0 px-3 text-xs" disabled={busy}>
              {copied ? <Check className="h-4 w-4 text-sage-600" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="mt-2 rounded-xl bg-amber-50 border border-amber-100 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800">
            Anyone with this link can read your calendar events. Keep it private — regenerate below to revoke it.
          </p>
          {confirmingRegenerate ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs text-charcoal-600">Replace the link everywhere it was added?</span>
              <button
                type="button"
                onClick={() => void saveToken(newCalendarToken())}
                disabled={busy}
                className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
              >
                {busy && <Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" />}
                Yes, generate a new link
              </button>
              <button
                type="button"
                onClick={() => setConfirmingRegenerate(false)}
                disabled={busy}
                className="text-xs font-medium text-charcoal-600 hover:text-charcoal-900"
              >
                Keep current link
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingRegenerate(true)}
              disabled={busy}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-red-500 hover:text-red-600"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Regenerate link (revokes the old one)
            </button>
          )}
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={() => void saveToken(newCalendarToken())}
            disabled={busy || !user}
            className="btn-primary mt-4"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Create live calendar link
          </button>
          <p className="mt-2 text-xs text-charcoal-400">
            Anyone with the link can read your events — only share it with calendar apps you trust.
          </p>
        </>
      )}

      {error && <p className="mt-3 rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
    </section>
  );
}

function AppearanceSection() {
  const { dark, toggleTheme } = useTheme();
  return (
    <section className="card p-5">
      <h3 className="text-sm font-semibold text-charcoal-900">Appearance</h3>
      <p className="mt-2 text-sm leading-relaxed text-charcoal-600">
        {dark
          ? 'Dark theme is on — the poster, inverted. Your choice is saved on this device.'
          : 'Light theme is on — white canvas, black ink. Your choice is saved on this device.'}
      </p>
      <button type="button" onClick={toggleTheme} aria-pressed={dark} className="btn-secondary mt-4">
        {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        {dark ? 'Switch to light theme' : 'Switch to dark theme'}
      </button>
    </section>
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
  const providers = Array.isArray(user?.identities)
    ? user.identities.map((identity) => identity.provider).filter(Boolean)
    : [];
  const isGoogleOnly = providers.length > 0 && providers.every((provider) => provider === 'google');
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
      if (!user) {
        setDeleteError('You need to be signed in to schedule deletion.');
        return;
      }
      if (isGoogleOnly) {
        if (deletePw.trim().toUpperCase() !== 'DELETE') {
          setDeleteError('Type DELETE to confirm. Google sign-in accounts do not have a MyDay password.');
          return;
        }
      } else if (!(await reauthenticate(deletePw))) {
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
    <section className="card p-5">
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
              any time before then from this page. {isGoogleOnly ? 'Type DELETE to confirm.' : 'Enter your password to confirm.'}
            </p>
            <div>
              <label className="label" htmlFor="sec-delete-pw">{isGoogleOnly ? 'Type DELETE to confirm' : 'Your password'}</label>
              <input
                id="sec-delete-pw"
                className="input"
                type={isGoogleOnly ? 'text' : 'password'}
                required
                value={deletePw}
                onChange={(e) => setDeletePw(e.target.value)}
                autoComplete={isGoogleOnly ? 'off' : 'current-password'}
                autoFocus
              />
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

interface WhatsAppLinkRow {
  phone_e164: string;
  linked_at: string | null;
  code_expires_at: string | null;
}

function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/[^\d]/g, '');
  if (digits.length < 9) return null;
  if (trimmed.startsWith('+')) return `+${digits}`;
  if (digits.startsWith('256')) return `+${digits}`;
  if (digits.startsWith('0')) return `+256${digits.slice(1)}`;
  return `+256${digits}`;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length < 6) return phone;
  return `+${digits.slice(0, 3)} ••• ••• ${digits.slice(-2)}`;
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function WhatsAppSection() {
  const { user } = useAuth();
  const [link, setLink] = useState<WhatsAppLinkRow | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [missingTable, setMissingTable] = useState(false);
  const [phone, setPhone] = useState('');
  const [pendingCode, setPendingCode] = useState<{ code: string; phone: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data, error } = await supabase
        .from('whatsapp_links')
        .select('phone_e164, linked_at, code_expires_at')
        .eq('user_id', user.id)
        .maybeSingle();
      if (error && /whatsapp_links|schema cache|42P01|PGRST205/i.test(error.message)) {
        setMissingTable(true);
      } else if (data) {
        setLink(data as WhatsAppLinkRow);
      }
      setLoaded(true);
    })();
  }, [user]);

  async function generateCode() {
    if (!user) return;
    setError(null);
    const normalized = normalizePhone(phone);
    if (!normalized) {
      setError('Enter a valid phone number, e.g. +256700000000.');
      return;
    }
    setBusy(true);
    try {
      const code = String(100000 + Math.floor(Math.random() * 900000));
      const hash = await sha256Hex(code);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      const { error } = await supabase.from('whatsapp_links').upsert(
        {
          user_id: user.id,
          phone_e164: normalized,
          code_hash: hash,
          code_expires_at: expiresAt,
          linked_at: null,
        },
        { onConflict: 'user_id' },
      );
      if (error) throw error;
      setPendingCode({ code, phone: normalized });
      setLink({ phone_e164: normalized, linked_at: null, code_expires_at: expiresAt });
    } catch (err) {
      setError(
        err instanceof Error && /whatsapp_links|schema cache|42P01|PGRST205/i.test(err.message)
          ? "WhatsApp linking isn't enabled yet — apply migration 20261218130000_whatsapp_links.sql in Supabase first."
          : err instanceof Error ? err.message : 'Could not generate a code. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function unlink() {
    if (!user) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.from('whatsapp_links').delete().eq('user_id', user.id);
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    setLink(null);
    setPendingCode(null);
    setPhone('');
  }

  return (
    <section className="card p-5">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-charcoal-900">
        <MessageCircle className="h-4 w-4 text-sage-600" /> WhatsApp
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-charcoal-600">
        Enter expenses, tasks and journal lines straight from WhatsApp — send e.g.
        <span className="font-mono text-xs"> expense 12000 food</span>,
        <span className="font-mono text-xs"> task Pay rent tomorrow</span>, or any text to journal it.
      </p>

      {!loaded ? (
        <p className="mt-3 text-sm text-charcoal-500">Checking WhatsApp link…</p>
      ) : missingTable ? (
        <p className="mt-3 rounded-xl bg-cream-100 px-4 py-3 text-sm text-charcoal-600">
          WhatsApp linking isn&apos;t enabled yet — apply migration{' '}
          <span className="font-mono text-xs">20261218130000_whatsapp_links.sql</span> in Supabase, then refresh.
        </p>
      ) : link?.linked_at ? (
        <>
          <p className="mt-3 text-sm text-charcoal-700">
            Connected: <strong>{maskPhone(link.phone_e164)}</strong>
            {link.linked_at && <> since {formatDate(link.linked_at.slice(0, 10))}</>}
          </p>
          <button onClick={unlink} disabled={busy} className="mt-3 text-sm font-medium text-red-500 hover:text-red-600 disabled:opacity-50">
            Unlink this number
          </button>
        </>
      ) : pendingCode ? (
        <>
          <p className="mt-3 text-sm text-charcoal-700">
            Send this code as a WhatsApp message to the MyDay number, from <strong>{maskPhone(pendingCode.phone)}</strong>:
          </p>
          <p className="tabular mt-2 inline-block rounded-xl bg-sage-50 px-4 py-2 text-2xl font-bold tracking-widest text-sage-700">
            {pendingCode.code}
          </p>
          <p className="mt-2 text-xs text-charcoal-400">Code expires in 10 minutes. After linking, refresh this page to see Connected.</p>
          <button onClick={unlink} disabled={busy} className="mt-3 text-sm font-medium text-red-500 hover:text-red-600 disabled:opacity-50">
            Cancel link
          </button>
        </>
      ) : (
        <>
          <div className="mt-4 flex gap-2">
            <div className="flex-1">
              <label className="label" htmlFor="wa-phone">Your WhatsApp number</label>
              <input
                id="wa-phone"
                className="input tabular"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+256700000000"
                autoComplete="tel"
              />
            </div>
            <button onClick={generateCode} disabled={busy} className="btn-primary mt-6 shrink-0">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Get code
            </button>
          </div>
          <p className="mt-2 text-xs text-charcoal-400">
            We’ll show a 6-digit code — send it to the MyDay WhatsApp number from that phone to link it.
          </p>
        </>
      )}

      {error && <p className="mt-3 rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
    </section>
  );
}
