// SOA JAAGO — the "this was not me" page opened from the e-mail sent to an admin's OLD address when someone asks to move
// their sign-in e-mail. It only cancels when the button is pressed (so a mail scanner opening the link changes nothing).
import { useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { ShieldAlert, Loader2 } from 'lucide-react';
import { adminCancelEmailChangeByLink, errorMessage } from './adminApi';
import './AdminLogin.css';

export default function CancelEmailChange() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [state, setState] = useState<'ask' | 'busy' | 'done' | 'none'>('ask');
  const [error, setError] = useState('');

  const cancel = async () => {
    setState('busy');
    setError('');
    try {
      setState((await adminCancelEmailChangeByLink(token)) ? 'done' : 'none');
    } catch (e) {
      setError(errorMessage(e, 'Could not reach the server.'));
      setState('ask');
    }
  };

  return (
    <div className="al">
      <div className="al-main" style={{ margin: 'auto' }}>
        <div className="al-card">
          <span className="al-lock">
            <ShieldAlert size={20} />
          </span>
          <h2>Cancel the e-mail change</h2>
          {state === 'done' && (
            <>
              <p className="al-sub">The change was cancelled and your account was signed out everywhere. Nothing else changed.</p>
              <Link to="/login">Go to sign in</Link>
            </>
          )}
          {state === 'none' && (
            <>
              <p className="al-sub">This link is no longer valid: the change was already cancelled or has already taken effect. If you did not expect that, tell the main admin.</p>
              <Link to="/login">Go to sign in</Link>
            </>
          )}
          {(state === 'ask' || state === 'busy') && (
            <>
              <p className="al-sub">
                Someone asked to move this admin account’s sign-in e-mail. If that was not you, cancel it now. This also signs the account out everywhere.
              </p>
              {!token && <p className="al-error">This link is incomplete. Open it again from the e-mail.</p>}
              {error && <p className="al-error" role="alert">{error}</p>}
              <button className="al-submit" disabled={state === 'busy' || !token} onClick={() => void cancel()}>
                {state === 'busy' ? <Loader2 size={18} className="al-spin" /> : 'This was not me — cancel the change'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
