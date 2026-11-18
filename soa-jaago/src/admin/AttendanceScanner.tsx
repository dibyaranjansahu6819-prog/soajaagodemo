// Local admin (attendance team) → scan a member's profile QR to mark attendance.
// Uses the browser's BarcodeDetector where available (Chrome on Android / macOS),
// with a manual "type the JAAGO ID" fallback for every device.
import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, CheckCircle2, XCircle, Keyboard, Users } from 'lucide-react';
import { parseAttendanceQR } from './adminAuth';
import './adminPanels.css';

export interface Checkin {
  jaagoId: string;
  at: string;
}

const CHECKINS_KEY = 'jaago_checkins';
const dayKey = () => new Date().toISOString().slice(0, 10);

/** Today's check-ins on this device (kept so the attendance team's Today screen can show them). */
export function readCheckins(): Checkin[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CHECKINS_KEY) || '{}');
    return raw.date === dayKey() ? raw.list || [] : [];
  } catch {
    return [];
  }
}
function saveCheckins(list: Checkin[]) {
  try {
    localStorage.setItem(CHECKINS_KEY, JSON.stringify({ date: dayKey(), list }));
  } catch {
    /* ignore */
  }
}

interface BarcodeDetectorLike {
  detect(src: CanvasImageSource): Promise<{ rawValue: string }[]>;
}


export default function AttendanceScanner({ eventName, capacity }: { eventName: string; capacity: number }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const seen = useRef<Set<string>>(new Set(readCheckins().map((c) => c.jaagoId)));
  const [camOn, setCamOn] = useState(false);
  const [camMsg, setCamMsg] = useState('');
  const [manual, setManual] = useState('');
  const [last, setLast] = useState<{ ok: boolean; text: string } | null>(null);
  const [list, setList] = useState<Checkin[]>(readCheckins);

  const record = (raw: string) => {
    const parsed = parseAttendanceQR(raw);
    if (!parsed) {
      setLast({ ok: false, text: 'Not a JAAGO member QR.' });
      return;
    }
    if (seen.current.has(parsed.jaagoId)) {
      setLast({ ok: false, text: `${parsed.jaagoId} is already checked in.` });
      return;
    }
    seen.current.add(parsed.jaagoId);
    const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    setList((l) => {
      const next = [{ jaagoId: parsed.jaagoId, at: time }, ...l];
      saveCheckins(next);
      return next;
    });
    setLast({ ok: true, text: `${parsed.jaagoId} marked present · activity verified` });
    try {
      navigator.vibrate?.(80);
    } catch {
      /* ignore */
    }
  };

  const stop = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamOn(false);
  };

  const start = async () => {
    const Detector = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => BarcodeDetectorLike }).BarcodeDetector;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamMsg('Camera is not available in this browser. Type the JAAGO ID instead.');
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = s;
      if (videoRef.current) videoRef.current.srcObject = s;
      setCamOn(true);
      setCamMsg(Detector ? 'Point the camera at the member’s QR.' : 'This browser cannot read QR codes from the camera — type the JAAGO ID below.');
      if (Detector) loop(new Detector({ formats: ['qr_code'] }));
    } catch {
      setCamMsg('Camera permission was denied. Type the JAAGO ID instead.');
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
            record(raw);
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

  const pct = Math.min(100, Math.round((list.length / capacity) * 100));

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

        <form
          className="ap-manual"
          onSubmit={(e) => {
            e.preventDefault();
            if (manual.trim()) record(manual);
            setManual('');
          }}
        >
          <Keyboard size={16} />
          <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Or type JAAGO ID, e.g. JG-2026-4821" aria-label="JAAGO ID" />
          <button className="btn btn-primary">Check in</button>
        </form>

        {last && (
          <div className={`ap-result ${last.ok ? 'is-ok' : 'is-bad'}`} role="status">
            {last.ok ? <CheckCircle2 size={18} /> : <XCircle size={18} />} {last.text}
          </div>
        )}
      </div>

      <div className="card ap-card">
        <h3>
          <Users size={18} /> Checked in · {list.length} / {capacity}
        </h3>
        <div className="ap-meter">
          <span style={{ width: `${pct}%` }} />
        </div>
        {list.length === 0 ? (
          <p className="ap-muted">No one checked in yet. Scans appear here instantly.</p>
        ) : (
          <ul className="ap-checkins">
            {list.map((c) => (
              <li key={c.jaagoId}>
                <code>{c.jaagoId}</code>
                <span>{c.at}</span>
                <b>Verified</b>
              </li>
            ))}
          </ul>
        )}
        <p className="ap-muted ap-foot">Production: each scan calls a Supabase Edge Function that checks the event is live, the member exists and was not already marked, then records the verified activity on the member's profile (it counts towards their events attended and the 2 offline activities Jaago Voices needs).</p>
      </div>
    </div>
  );
}
