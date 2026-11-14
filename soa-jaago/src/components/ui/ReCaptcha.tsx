import { useEffect, useRef, useState } from 'react';
import CaptchaCheck from './CaptchaCheck';

/**
 * Google reCAPTCHA v2 ("I'm not a robot").
 *
 * • With `VITE_RECAPTCHA_SITE_KEY` set (in `.env`), the real Google widget is rendered and
 *   `onVerified` receives its token. The server MUST verify that token with the secret key
 *   (https://www.google.com/recaptcha/api/siteverify) before signing anyone in.
 * • Without a key (local demo), it falls back to the demo `CaptchaCheck` box.
 */
type GRecaptcha = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => number;
  reset: (id?: number) => void;
};
declare global {
  interface Window {
    grecaptcha?: GRecaptcha & { ready?: (cb: () => void) => void };
    __jaagoRecaptchaLoaded?: () => void;
  }
}

const SITE_KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY as string | undefined;
let scriptPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.grecaptcha?.render) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    window.__jaagoRecaptchaLoaded = () => resolve();
    const s = document.createElement('script');
    s.src = 'https://www.google.com/recaptcha/api.js?onload=__jaagoRecaptchaLoaded&render=explicit';
    s.async = true;
    s.defer = true;
    s.onerror = () => reject(new Error('reCAPTCHA failed to load'));
    document.head.appendChild(s);
  });
  return scriptPromise;
}

export default function ReCaptcha({ onVerified, onExpired }: { onVerified: (token: string) => void; onExpired?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!SITE_KEY) return;
    let alive = true;
    loadScript()
      .then(() => {
        if (!alive || !box.current || widget.current !== null || !window.grecaptcha) return;
        widget.current = window.grecaptcha.render(box.current, {
          sitekey: SITE_KEY,
          callback: (token: string) => onVerified(token),
          'expired-callback': () => onExpired?.(),
        });
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!SITE_KEY) {
    return (
      <div className="recaptcha-demo">
        <CaptchaCheck onVerified={onVerified} />
        <small>reCAPTCHA demo · add VITE_RECAPTCHA_SITE_KEY for the real Google check</small>
      </div>
    );
  }
  return failed ? <p className="al-error">Couldn’t load reCAPTCHA. Check your connection and reload.</p> : <div ref={box} className="recaptcha-box" />;
}
