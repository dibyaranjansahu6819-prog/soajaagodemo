'use client';
// Official "Sign in with Google" button (Google Identity Services). Needs NEXT_PUBLIC_GOOGLE_CLIENT_ID,
// the same OAuth client ID the backend has in GOOGLE_CLIENT_ID. `onCredential` receives the ID token.
import { useEffect, useRef, useState } from 'react';

export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

interface GoogleId {
  initialize: (o: Record<string, unknown>) => void;
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
}

let gsi: Promise<void> | null = null;
function loadGsi() {
  if (!gsi) {
    gsi = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Google script failed'));
      document.head.appendChild(s);
    });
  }
  return gsi;
}

export default function GoogleSignInButton({
  onCredential,
  disabled,
  width = 320,
}: {
  onCredential: (idToken: string) => void;
  disabled?: boolean;
  width?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(GOOGLE_CLIENT_ID ? null : 'Google sign-in is not configured (set NEXT_PUBLIC_GOOGLE_CLIENT_ID).');
  const cb = useRef(onCredential);
  cb.current = onCredential;

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let alive = true;
    loadGsi()
      .then(() => {
        const id = (window as unknown as { google?: { accounts: { id: GoogleId } } }).google?.accounts.id;
        if (!alive || !id || !box.current) return;
        id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r: { credential: string }) => cb.current(r.credential), ux_mode: 'popup' });
        id.renderButton(box.current, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width });
      })
      .catch(() => alive && setError('Could not load Google sign-in. Check your connection and reload.'));
    return () => {
      alive = false;
    };
  }, [width]);

  if (error) return <p role="alert" style={{ color: 'var(--danger, #b91c1c)', fontSize: 13 }}>{error}</p>;
  return <div ref={box} style={{ opacity: disabled ? 0.45 : 1, pointerEvents: disabled ? 'none' : 'auto', minHeight: 44 }} aria-disabled={disabled} />;
}
