import { useState } from 'react';
import { Mail, ShieldCheck } from 'lucide-react';
import { aGet, aPost, errorMessage, useAdminData } from './adminApi';
import { getAdminSession } from './adminAuth';
import './adminPanels.css';

interface Pending {
  newEmail: string;
  confirmed: boolean;
  effectiveAt: string | null;
}

/**
 * "My sign-in email" card for any signed-in admin. Moving the e-mail is done in steps so a stolen session or inbox
 * cannot quietly take the account over: a code goes to the NEW address, the OLD address is warned (with a cancel link),
 * and the new address only takes over after a waiting time (24 hours by default).
 */
export default function AccountEmail({ notify }: { notify?: (msg: string) => void }) {
  const { data, loading, reload } = useAdminData(() => aGet<{ pending: Pending | null }>('admin/account/email-change/'));
  const pending = data?.pending ?? null;
  const current = getAdminSession()?.email ?? '';
  const [newEmail, setNewEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      notify?.(done);
      reload();
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim()) return setError('Enter the new email address.');
    if (await run(() => aPost('admin/account/email-change/', { newEmail: newEmail.trim().toLowerCase() }), 'A confirmation code was sent to the new address.')) {
      setNewEmail('');
    }
  };

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return setError('Type the code from the email.');
    if (await run(() => aPost('admin/account/email-change/confirm/', { code: code.trim() }), 'Confirmed. The change takes effect after the waiting time.')) setCode('');
  };

  const cancel = () => void run(() => aPost('admin/account/email-change/cancel/'), 'The email change was cancelled.');

  return (
    <div className="card ap-card" style={{ maxWidth: 560, marginTop: 18 }}>
      <h3>
        <Mail size={18} /> My sign-in email
      </h3>
      <p className="ap-muted" style={{ margin: 0 }}>
        One-time passwords are sent to <b>{current || 'your admin email'}</b>. To move to another address you confirm it with a code, and your current address
        is warned and can cancel the change.
      </p>

      {loading && <p className="ap-muted">Loading…</p>}

      {!loading && !pending && (
        <form onSubmit={start} style={{ display: 'grid', gap: 10 }}>
          <label>
            <span>New email address</span>
            <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="new-address@yourdomain.org" autoComplete="off" />
          </label>
          {error && <p className="ap-error">{error}</p>}
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Sending…' : 'Send a confirmation code'}
          </button>
        </form>
      )}

      {!loading && pending && !pending.confirmed && (
        <form onSubmit={confirm} style={{ display: 'grid', gap: 10 }}>
          <p style={{ margin: 0 }}>
            A code was sent to <b>{pending.newEmail}</b>. It works once and expires in about 10 minutes.
          </p>
          <label>
            <span>Confirmation code</span>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="K7QM4-XP92D" autoComplete="off" spellCheck={false} />
          </label>
          {error && <p className="ap-error">{error}</p>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary" disabled={busy}>
              Confirm
            </button>
            <button type="button" className="btn btn-outline" onClick={cancel} disabled={busy}>
              Cancel the change
            </button>
          </div>
        </form>
      )}

      {!loading && pending?.confirmed && (
        <div style={{ display: 'grid', gap: 10 }}>
          <p style={{ margin: 0 }}>
            <ShieldCheck size={16} style={{ verticalAlign: 'text-bottom' }} /> Your sign-in email will change to <b>{pending.newEmail}</b> after{' '}
            <b>{pending.effectiveAt ? new Date(pending.effectiveAt).toLocaleString() : 'the waiting time'}</b>. Until then <b>{current}</b> keeps working, and a warning
            with a cancel link was sent to it. When the change happens, every session is signed out.
          </p>
          {error && <p className="ap-error">{error}</p>}
          <button type="button" className="btn btn-outline" onClick={cancel} disabled={busy}>
            Cancel the change
          </button>
        </div>
      )}
    </div>
  );
}
