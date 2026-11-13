import { useState } from 'react';
import { ShieldCheck, Loader2 } from 'lucide-react';
import './CaptchaCheck.css';

/**
 * Human-verification box (DEMO stand-in).
 *
 * PRODUCTION — must be replaced before launch:
 *  • Render Cloudflare Turnstile (spec) or Google reCAPTCHA here with the public
 *    site key from `import.meta.env.VITE_TURNSTILE_SITE_KEY`.
 *  • Send the returned token with the sign-up request; the Supabase Edge Function
 *    verifies it with the SECRET key before creating the account.
 *  • Pair it with server-side rate limiting (sign-ups are expected in bursts of
 *    20–30 per minute at events — allow that, block anything beyond).
 */
export default function CaptchaCheck({ onVerified }: { onVerified: (token: string) => void }) {
  const [state, setState] = useState<'idle' | 'checking' | 'done'>('idle');

  const verify = () => {
    if (state !== 'idle') return;
    setState('checking');
    setTimeout(() => {
      setState('done');
      onVerified(`demo-${Date.now()}`);
    }, 900);
  };

  return (
    <button
      type="button"
      className={`captcha-check is-${state}`}
      onClick={verify}
      aria-pressed={state === 'done'}
      aria-label="Verify you are human"
    >
      <span className="captcha-check__box" aria-hidden="true">
        {state === 'checking' && <Loader2 size={16} className="captcha-check__spin" />}
        {state === 'done' && <ShieldCheck size={16} />}
      </span>
      <span className="captcha-check__text">
        {state === 'done' ? 'Verified — you’re human' : state === 'checking' ? 'Checking…' : 'Verify you are human'}
      </span>
      <span className="captcha-check__brand">Protected · bot check</span>
    </button>
  );
}
