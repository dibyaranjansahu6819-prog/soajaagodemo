import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import './AvatarCropper.css';

/** Side of the square the member adjusts their photo inside (CSS pixels), and of the picture that is uploaded. */
const VIEW = 300;
const OUTPUT = 512;

interface Props {
  file: File;
  onCancel: () => void;
  /** Receives the cropped square picture (a JPEG file). Throw to keep the dialog open and show the message. */
  onSave: (cropped: File) => Promise<void>;
}

/**
 * A fixed square frame: the member drags the photo and zooms it until it sits right inside the frame, then saves.
 * Only the part inside the square is uploaded (like choosing a profile photo in WhatsApp).
 */
export default function AvatarCropper({ file, onCancel, onSave }: Props) {
  const [src, setSrc] = useState('');
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1); // 1 = the photo just covers the square
  const [pos, setPos] = useState({ x: 0, y: 0 }); // top-left of the photo inside the square
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const imgRef = useRef<HTMLImageElement>(null);
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // size of the photo on screen at the current zoom
  const base = natural ? VIEW / Math.min(natural.w, natural.h) : 1;
  const shownW = natural ? natural.w * base * zoom : VIEW;
  const shownH = natural ? natural.h * base * zoom : VIEW;

  /** Keep the photo covering the whole square: no empty edges. */
  const clamp = (x: number, y: number, w = shownW, h = shownH) => ({
    x: Math.min(0, Math.max(VIEW - w, x)),
    y: Math.min(0, Math.max(VIEW - h, y)),
  });

  const onLoad = () => {
    const img = imgRef.current;
    if (!img) return;
    const n = { w: img.naturalWidth, h: img.naturalHeight };
    setNatural(n);
    const b = VIEW / Math.min(n.w, n.h);
    setPos({ x: (VIEW - n.w * b) / 2, y: (VIEW - n.h * b) / 2 }); // start centred
  };

  /** Zoom around the middle of the square so the photo does not jump. */
  const changeZoom = (next: number) => {
    if (!natural) return;
    const z = Math.min(4, Math.max(1, next));
    const w = natural.w * base * z;
    const h = natural.h * base * z;
    const cx = (VIEW / 2 - pos.x) / shownW; // which part of the photo is in the middle
    const cy = (VIEW / 2 - pos.y) / shownH;
    setZoom(z);
    setPos(clamp(VIEW / 2 - cx * w, VIEW / 2 - cy * h, w, h));
  };

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { px: e.clientX, py: e.clientY, x: pos.x, y: pos.y };
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    setPos(clamp(d.x + e.clientX - d.px, d.y + e.clientY - d.py));
  };
  const up = () => {
    drag.current = null;
  };

  const save = async () => {
    const img = imgRef.current;
    if (!img || !natural) return;
    setBusy(true);
    setError('');
    try {
      // the part of the original photo that is inside the square
      const scale = base * zoom;
      const sx = -pos.x / scale;
      const sy = -pos.y / scale;
      const side = VIEW / scale;
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT;
      canvas.height = OUTPUT;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Your browser could not prepare the photo.');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, OUTPUT, OUTPUT);
      ctx.drawImage(img, sx, sy, side, side, 0, 0, OUTPUT, OUTPUT);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!blob) throw new Error('Could not prepare that photo.');
      await onSave(new File([blob], 'profile.jpg', { type: 'image/jpeg' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that photo.');
      setBusy(false);
    }
  };

  return (
    <div className="avc-overlay" role="dialog" aria-modal="true" aria-label="Adjust your profile photo" onClick={busy ? undefined : onCancel}>
      <div className="avc-card" onClick={(e) => e.stopPropagation()}>
        <h3>Adjust your photo</h3>
        <p className="avc-hint">Drag the photo and zoom until it fits inside the square.</p>

        <div
          className="avc-frame"
          style={{ width: VIEW, height: VIEW }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onWheel={(e) => changeZoom(zoom - e.deltaY * 0.002)}
        >
          {src && (
            <img
              ref={imgRef}
              src={src}
              alt=""
              draggable={false}
              onLoad={onLoad}
              style={{ width: shownW, height: shownH, transform: `translate(${pos.x}px, ${pos.y}px)` }}
            />
          )}
          <span className="avc-grid" aria-hidden="true" />
        </div>

        <label className="avc-zoom">
          <span>Zoom</span>
          <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => changeZoom(Number(e.target.value))} disabled={!natural || busy} />
        </label>

        {error && (
          <p role="alert" className="avc-error">
            {error}
          </p>
        )}

        <div className="avc-actions">
          <button type="button" className="mdp-link" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="mdx-btn" onClick={() => void save()} disabled={!natural || busy}>
            {busy ? 'Saving…' : 'Save photo'}
          </button>
        </div>
      </div>
    </div>
  );
}
