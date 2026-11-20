'use client';
// DEVELOPMENT ONLY — floating device-preview switcher for testing layouts on localhost.
//
// app/providers.tsx only imports this when NODE_ENV === 'development'. That condition is a
// build-time constant, so the production build drops the import and none of this code ships.
//
// How it works: the selected device opens the current page in a same-origin <iframe> at that
// exact width and height. The page inside really has that viewport width, so the real CSS
// media queries apply (no transform: scale). It never changes the page you are on.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Monitor, RotateCw, Smartphone, Tablet, X } from 'lucide-react';

interface Device {
  key: string;
  label: string;
  w: number;
  h: number;
  icon: typeof Monitor;
}

const DEVICES: Device[] = [
  { key: 'desktop', label: 'Desktop', w: 1440, h: 900, icon: Monitor },
  { key: 'tablet', label: 'Tablet', w: 768, h: 1024, icon: Tablet },
  { key: 'mobile', label: 'Mobile', w: 390, h: 844, icon: Smartphone },
  { key: 'mobile-375', label: 'Mobile S', w: 375, h: 667, icon: Smartphone },
  { key: 'mobile-320', label: 'Mobile XS', w: 320, h: 640, icon: Smartphone },
];

// a tab docked to the right edge, vertically centred: never over a header, navbar or account buttons
const CSS = `
.dvp-fab{position:fixed;top:50%;right:0;z-index:2147483000;display:flex;flex-direction:column;gap:2px;padding:6px 4px;border-radius:14px 0 0 14px;transform:translateY(-50%);background:rgba(15,23,42,.9);box-shadow:-6px 8px 24px -10px rgba(0,0,0,.55);font:600 12px/1 system-ui,sans-serif}
.dvp-fab button{display:grid;place-items:center;width:36px;height:36px;border:0;border-radius:999px;background:none;color:#e2e8f0;cursor:pointer}
.dvp-fab button:hover,.dvp-fab button[aria-expanded=true]{background:rgba(255,255,255,.14);color:#fff}
.dvp-fab button:focus-visible,.dvp-menu button:focus-visible,.dvp-bar button:focus-visible{outline:2px solid #f59e0b;outline-offset:2px}
.dvp-menu{position:fixed;top:50%;right:52px;z-index:2147483001;min-width:210px;padding:6px;border-radius:14px;transform:translateY(-50%);background:#0f172a;color:#e2e8f0;box-shadow:0 18px 40px -12px rgba(0,0,0,.6);font:500 13px/1.2 system-ui,sans-serif}
.dvp-menu p{margin:6px 10px 8px;color:#94a3b8;font-size:11px;letter-spacing:.06em;text-transform:uppercase}
.dvp-menu button{display:flex;align-items:center;gap:10px;width:100%;min-height:40px;padding:8px 10px;border:0;border-radius:10px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.dvp-menu button:hover{background:rgba(255,255,255,.08)}
.dvp-menu small{margin-left:auto;color:#94a3b8}
.dvp-stage{position:fixed;inset:0;z-index:2147483002;display:flex;flex-direction:column;background:#1e293b}
.dvp-bar{display:flex;align-items:center;gap:8px;padding:8px 12px;background:#0f172a;color:#e2e8f0;font:500 13px/1.2 system-ui,sans-serif}
.dvp-bar b{font-weight:700}.dvp-bar code{color:#94a3b8;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dvp-bar .dvp-sp{flex:1}
.dvp-bar button{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 12px;border:1px solid rgba(255,255,255,.16);border-radius:999px;background:none;color:inherit;font:inherit;cursor:pointer}
.dvp-bar button.is-on{background:#f59e0b;border-color:#f59e0b;color:#0f172a}
.dvp-scroll{flex:1;overflow:auto;padding:24px}
.dvp-frame{display:block;margin:0 auto;border:0;border-radius:18px;background:#fff;box-shadow:0 30px 60px -20px rgba(0,0,0,.6)}
`;

export default function DevicePreview() {
  // Inside the preview iframe this renders nothing, so the toolbar never nests.
  const [embedded] = useState(() => window.self !== window.top);
  const [menuOpen, setMenuOpen] = useState(false);
  const [device, setDevice] = useState<Device | null>(null);
  const [landscape, setLandscape] = useState(false);
  const [src, setSrc] = useState('/');
  // the address shown in the bar follows navigation inside the preview
  const [shownUrl, setShownUrl] = useState('/');
  const frameRef = useRef<HTMLIFrameElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  const open = useCallback((d: Device) => {
    const here = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    setSrc(here);
    setShownUrl(here);
    setDevice(d);
    setMenuOpen(false);
  }, []);

  // after closing, focus goes back to the toolbar button (it re-mounts once the stage is gone)
  const refocus = useRef(false);
  const close = useCallback(() => {
    refocus.current = true;
    setDevice(null);
    setMenuOpen(false);
  }, []);
  useEffect(() => {
    if (!device && refocus.current) {
      refocus.current = false;
      toggleRef.current?.focus();
    }
  }, [device, menuOpen]);

  useEffect(() => {
    if (!menuOpen && !device) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen, device, close]);

  if (embedded) return null;

  const w = device ? (landscape ? device.h : device.w) : 0;
  const h = device ? (landscape ? device.w : device.h) : 0;
  const frameUrl = () => {
    try {
      const l = frameRef.current?.contentWindow?.location;
      return l ? `${l.pathname}${l.search}` : src;
    } catch {
      return src;
    }
  };

  return (
    <>
      <style>{CSS}</style>
      {!device && (
        <div className="dvp-fab" role="group" aria-label="Device preview (development only)">
          <button
            ref={toggleRef}
            type="button"
            aria-label="Open device preview"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-controls="dvp-menu"
            onClick={() => setMenuOpen((o) => !o)}
            title="Device preview (dev only)"
          >
            <Monitor size={17} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Preview at tablet width (768px)" title="Tablet 768px" onClick={() => open(DEVICES[1])}>
            <Tablet size={17} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Preview at mobile width (390px)" title="Mobile 390px" onClick={() => open(DEVICES[2])}>
            <Smartphone size={17} aria-hidden="true" />
          </button>
        </div>
      )}

      {menuOpen && !device && (
        <div id="dvp-menu" className="dvp-menu" role="menu" aria-label="Preview size">
          <p>Preview this page at</p>
          {DEVICES.map((d) => (
            <button key={d.key} type="button" role="menuitem" onClick={() => open(d)}>
              <d.icon size={16} aria-hidden="true" />
              {d.label}
              <small>
                {d.w}×{d.h}
              </small>
            </button>
          ))}
        </div>
      )}

      {device && (
        <div className="dvp-stage" role="dialog" aria-modal="true" aria-label={`Device preview: ${device.label}`}>
          <div className="dvp-bar">
            <b>
              {w}×{h}
            </b>
            <code title={shownUrl}>{shownUrl}</code>
            <span className="dvp-sp" />
            {DEVICES.map((d) => (
              <button key={d.key} type="button" className={d.key === device.key ? 'is-on' : ''} aria-pressed={d.key === device.key} onClick={() => setDevice(d)}>
                <d.icon size={14} aria-hidden="true" />
                {d.w}
              </button>
            ))}
            <button type="button" aria-pressed={landscape} onClick={() => setLandscape((v) => !v)} title="Rotate">
              <RotateCw size={14} aria-hidden="true" /> {landscape ? 'Landscape' : 'Portrait'}
            </button>
            <button type="button" onClick={close} aria-label="Close preview">
              <X size={15} aria-hidden="true" /> Close
            </button>
          </div>
          <div className="dvp-scroll">
            <iframe ref={frameRef} className="dvp-frame" title={`${device.label} preview`} src={src} style={{ width: w, height: h }} onLoad={() => setShownUrl(frameUrl())} />
          </div>
        </div>
      )}
    </>
  );
}
