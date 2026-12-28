// Local admin (attendance team) → scan a member's rotating QR to mark attendance, through the API.
//
// The member's card shows a QR that changes every 15 seconds (JAAGO|<id>|<ref>|<code>), so a screenshot cannot be
// reused. The server checks the code, that an event is LIVE and that the member was not already marked. A typed ID
// needs the 6-digit code from the member's card; a member whose phone is dead goes through the logged manual override.
// Uses the browser's BarcodeDetector where available (Chrome on Android / macOS), with typing as the fallback.
import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, CheckCircle2, XCircle, Keyboard, Users } from 'lucide-react';
import { aGet, aPost, errorMessage, rows, useAdminData } from './adminApi';
import { mediaUrl } from '../lib/api';
import './adminPanels.css';

interface BarcodeDetectorLike {
  detect(src: CanvasImageSource): Promise<{ rawValue: string }[]>;
}

interface ScanDone {
  ok: boolean;
  jaagoId: string;
  name: string;
  avatar: string | null;
  manual?: boolean;
  checkedIn: number;
  at: string;
}

export default function AttendanceScanner({ eventName, eventId, capacity, onChange }: { eventName: string; eventId?: number; capacity: number; onChange?: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [camOn, setCamOn] = useState(false);
  const [camMsg, setCamMsg] = useState('');
  const [manualId, setManualId] = useState('');
  const [code, setCode] = useState('');
  const [reason, setReason] = useState('');
  const [override, setOverride] = useState(false);
  const [last, setLast] = useState<{ ok: boolean; text: string; avatar?: string | null } | null>(null);
  const today = useAdminData(() => aGet<{ total: number; results: { jaagoId: string; name: string; at: string; manual: boolean }[] }>('attendance/today/', { limit: 100, eventId }), [eventId]);
  const list = rows<{ jaagoId: string; name: string; at: string; manual: boolean }>(today.data);
  const total = today.data?.total ?? list.length;
  const busy = useRef(false);

  const done = (r: ScanDone) => {
    setLast({ ok: true, text: `${r.name} (${r.jaagoId}) marked present${r.manual ? ' · manual override' : ''} · activity verified`, avatar: r.avatar });
    today.reload();
    onChange?.();
    try {
      navigator.vibrate?.(80);
    } catch {
      /* ignore */
    }
  };

  /** Camera: the whole QR text goes to the server, which checks the code. */
  const scan = async (payload: string, typedCode?: string) => {
    if (busy.current) return;
    busy.current = true;
    try {
      done(await aPost<ScanDone>('attendance/scan/', { payload, ...(typedCode ? { code: typedCode } : {}), ...(eventId ? { eventId } : {}) }));
    } catch (e) {
      setLast({ ok: false, text: errorMessage(e) });
    } finally {
      busy.current = false;
    }
  };

  const manual = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = manualId.trim().toUpperCase();
    if (!id) return;
    if (override) {
      busy.current = true;
      try {
        done(await aPost<ScanDone>('attendance/manual/', { jaagoId: id, reason: reason.trim(), ...(eventId ? { eventId } : {}) }));
        setManualId('');
        setReason('');
      } catch (err) {
        setLast({ ok: false, text: errorMessage(err) });
      } finally {
        busy.current = false;
      }
      return;
    }
    await scan(id, code.replace(/\s|-/g, ''));
    setManualId('');
    setCode('');
  };

  const stop = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamOn(false);
  };

  const start = async () => {
    const Detector = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => BarcodeDetectorLike }).BarcodeDetector;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamMsg('Camera is not available in this browser. Type the JAAGO ID and code instead.');
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = s;
      if (videoRef.current) videoRef.current.srcObject = s;
      setCamOn(true);
      setCamMsg(Detector ? 'Point the camera at the member’s QR.' : 'This browser cannot read QR codes from the camera — type the JAAGO ID and code below.');
      if (Detector) loop(new Detector({ formats: ['qr_code'] }));
    } catch {
      setCamMsg('Camera permission was denied. Type the JAAGO ID and code instead.');
    }
  };

  const loop = (det: BarcodeDetectorLike) => {
    let lastRaw = '';
    const tick = async () => {
      if (!streamRef.current || !videoRef.current) return;
      try {
        if (videoRef.current.readyState >= 2) {
          const codes = await det.detect(videoRef.current);
          const raw = codes[0]?.rawValue;
          if (raw && raw !== lastRaw) {
            lastRaw = raw;
            void scan(raw);
            window.setTimeout(() => (lastRaw = ''), 2500);
          }
        }
      } catch {
        /* frame not ready */
      }
      window.setTimeout(tick, 250);
    };
    tick();
  };

  useEffect(() => stop, []);

  const pct = Math.min(100, Math.round((total / Math.max(1, capacity)) * 100));

  return (
    <div className="ap-scan">
      <div className="card ap-card ap-scan__cam">
        <div className="ap-scan__head">
          <div>
            <h3>Scan member QR</h3>
            <p>{eventName}</p>
          </div>
          <button className={`btn ${camOn ? 'btn-outline' : 'btn-primary'}`} onClick={camOn ? stop : start}>
            {camOn ? <CameraOff size={16} /> : <Camera size={16} />} {camOn ? 'Stop camera' : 'Start camera'}
          </button>
        </div>
        <div className={`ap-viewfinder ${camOn ? 'is-on' : ''}`}>
          <video ref={videoRef} autoPlay muted playsInline />
          {!camOn && (
            <span>
              <Camera size={34} /> Camera off
            </span>
          )}
          <i className="tl" />
          <i className="tr" />
          <i className="bl" />
          <i className="br" />
        </div>
        {camMsg && <p className="ap-muted">{camMsg}</p>}

        <div className={`ap-manual-block ${!camOn ? 'is-emphasized' : ''}`}>
          <h4>
            <Keyboard size={16} /> {camOn ? 'Or type it in' : 'Camera not working? Type it in instead'}
          </h4>
          <form className="ap-manual" onSubmit={manual}>
            <label>
              <span>JAAGO ID</span>
              <input value={manualId} onChange={(e) => setManualId(e.target.value)} placeholder="e.g. JG-2026-4821" aria-label="JAAGO ID" />
            </label>
            {override ? (
              <label>
                <span>Reason</span>
                <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. phone battery died" aria-label="Reason for manual check-in" />
              </label>
            ) : (
              <label>
                <span>Code on the card</span>
                <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" placeholder="6-digit code" aria-label="Code on the member's card" />
              </label>
            )}
            <button className="btn btn-primary" disabled={!manualId.trim() || (override ? reason.trim().length < 3 : code.replace(/\D/g, '').length !== 6)}>
              Check in
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setOverride((o) => !o)}>
              {override ? 'Use the card code instead' : 'Phone dead? Manual override'}
            </button>
          </form>
        </div>

        {last && (
          <div className={`ap-result ${last.ok ? 'is-ok' : 'is-bad'}`} role="status">
            {last.ok ? <CheckCircle2 size={18} /> : <XCircle size={18} />} {last.text}
            {last.avatar && <img src={mediaUrl(last.avatar)} alt="" style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover', marginLeft: 'auto' }} />}
          </div>
        )}
      </div>

      <div className="card ap-card">
        <h3>
          <Users size={18} /> Checked in · {total} / {capacity}
        </h3>
        <div className="ap-meter">
          <span style={{ width: `${pct}%` }} />
        </div>
        {list.length === 0 ? (
          <p className="ap-muted">No one checked in yet. Scans appear here instantly.</p>
        ) : (
          <ul className="ap-checkins">
            {list.map((c, i) => (
              <li key={`${c.jaagoId}-${i}`}>
                <code>{c.jaagoId}</code>
                <span>
                  {c.name} · {c.at}
                </span>
                <b>{c.manual ? 'Manual' : 'Verified'}</b>
              </li>
            ))}
          </ul>
        )}
        <p className="ap-muted ap-foot">Each scan is checked by the server: the event must be live, the code must be the member’s current one, and a member can be marked only once. Manual overrides need a reason and are logged.</p>
      </div>
    </div>
  );
}
