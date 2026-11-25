'use client';
// The member's rotating attendance QR (backend apps/attendance/totp.py).
// GET member/qr/ hands over this member's secret once; the phone then computes a new 6-digit code every
// 15 seconds (HMAC-SHA256, the same algorithm as the server) and the QR holds
//   JAAGO|<jaagoId>|<memberRef>|<code>
// A screenshot goes stale in seconds. Needs a secure context (https or localhost) for crypto.subtle.
import { useEffect, useRef, useState } from 'react';
import { apiGet } from '../lib/api';

interface QrConfig {
  jaagoId: string;
  memberRef: string;
  secret: string; // base64
  algorithm: string;
  stepSeconds: number;
  digits: number;
  serverTime: number;
}

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function codeFor(key: CryptoKey, counter: number, digits: number): Promise<string> {
  const buf = new ArrayBuffer(8);
  new DataView(buf).setBigUint64(0, BigInt(counter), false); // 8 bytes, big-endian
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, buf));
  const offset = mac[mac.length - 1] & 0x0f;
  const number = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(number % 10 ** digits).padStart(digits, '0');
}

export interface MemberQr {
  /** the string to draw as a QR; null until the secret is loaded */
  payload: string | null;
  /** current typed code ("123 456") */
  code: string | null;
  /** seconds until the code changes */
  secondsLeft: number;
  step: number;
  error: string | null;
}

export function useMemberQr(enabled = true): MemberQr {
  const [cfg, setCfg] = useState<QrConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ payload: string | null; code: string | null; secondsLeft: number }>({ payload: null, code: null, secondsLeft: 0 });
  const keyRef = useRef<CryptoKey | null>(null);
  const skew = useRef(0); // server clock minus phone clock, in ms

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    apiGet<QrConfig>('member/qr/')
      .then(async (c) => {
        if (!alive) return;
        skew.current = c.serverTime * 1000 - Date.now();
        keyRef.current = await crypto.subtle.importKey('raw', b64(c.secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
        setCfg(c);
      })
      .catch(() => alive && setError('Could not load your attendance QR. Check your connection.'));
    return () => {
      alive = false;
    };
  }, [enabled]);

  useEffect(() => {
    if (!cfg || !keyRef.current) return;
    let alive = true;
    const tick = async () => {
      const now = (Date.now() + skew.current) / 1000;
      const counter = Math.floor(now / cfg.stepSeconds);
      const code = await codeFor(keyRef.current as CryptoKey, counter, cfg.digits);
      if (!alive) return;
      setOut({
        payload: `JAAGO|${cfg.jaagoId}|${cfg.memberRef}|${code}`,
        code: `${code.slice(0, 3)} ${code.slice(3)}`,
        secondsLeft: Math.max(1, Math.ceil(cfg.stepSeconds - (now % cfg.stepSeconds))),
      });
    };
    void tick();
    const id = window.setInterval(() => void tick(), 1000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [cfg]);

  return { ...out, step: cfg?.stepSeconds ?? 15, error };
}
