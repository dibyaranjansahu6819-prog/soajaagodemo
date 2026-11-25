'use client';
// Human check for member sign-in and onboarding.
//   • NEXT_PUBLIC_TURNSTILE_SITE_KEY → Cloudflare Turnstile (backend CAPTCHA_PROVIDER=turnstile, the default)
//   • NEXT_PUBLIC_RECAPTCHA_SITE_KEY → Google reCAPTCHA v2 (backend CAPTCHA_PROVIDER=recaptcha)
//   • neither → the demo box; its token is only accepted by a backend running with CAPTCHA_DEV_BYPASS=true (DEBUG only).
// `onVerified` gets the token to send as `captchaToken`; `onExpired` fires when it must be redone.
import { useEffect, useRef, useState } from 'react';
import CaptchaCheck from './CaptchaCheck';

const TURNSTILE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const RECAPTCHA_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;

interface Widgets {
  turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; remove: (id: string) => void };
  grecaptcha?: { render: (el: HTMLElement, o: Record<string, unknown>) => number; reset: (id?: number) => void };
  __jaagoCaptchaReady?: () => void;
}

const scripts = new Map<string, Promise<void>>();
function loadScript(src: string): Promise<void> {
  let p = scripts.get(src);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('captcha script failed'));
      document.head.appendChild(s);
    });
    scripts.set(src, p);
  }
  return p;
}

export default function MemberCaptcha({ onVerified, onExpired }: { onVerified: (token: string) => void; onExpired?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const cb = useRef({ onVerified, onExpired });
  cb.current = { onVerified, onExpired };

  useEffect(() => {
    if (!TURNSTILE_KEY && !RECAPTCHA_KEY) return;
    let alive = true;
    let widgetId: string | number | null = null;
    const w = window as unknown as Widgets;
    const src = TURNSTILE_KEY
      ? 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      : 'https://www.google.com/recaptcha/api.js?render=explicit';
    loadScript(src)
      .then(() => {
        if (!alive || !box.current) return;
        const ready = () => {
          if (!alive || !box.current || widgetId !== null) return;
          if (TURNSTILE_KEY && w.turnstile) {
            widgetId = w.turnstile.render(box.current, {
              sitekey: TURNSTILE_KEY,
              callback: (t: string) => cb.current.onVerified(t),
              'expired-callback': () => cb.current.onExpired?.(),
            });
          } else if (RECAPTCHA_KEY && w.grecaptcha) {
            widgetId = w.grecaptcha.render(box.current, {
              sitekey: RECAPTCHA_KEY,
              callback: (t: string) => cb.current.onVerified(t),
              'expired-callback': () => cb.current.onExpired?.(),
            });
          }
        };
        // reCAPTCHA's render() is only available after its own ready signal
        const g = w.grecaptcha as { ready?: (f: () => void) => void } | undefined;
        if (RECAPTCHA_KEY && g?.ready) g.ready(ready);
        else ready();
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (TURNSTILE_KEY && widgetId !== null) w.turnstile?.remove(String(widgetId));
    };
  }, []);

  if (!TURNSTILE_KEY && !RECAPTCHA_KEY) return <CaptchaCheck onVerified={onVerified} />;
  return failed ? (
    <p role="alert">Couldn’t load the human check. Check your connection and reload.</p>
  ) : (
    <div ref={box} />
  );
}
