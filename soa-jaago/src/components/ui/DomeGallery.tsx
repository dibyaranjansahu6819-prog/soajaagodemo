import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './DomeGallery.css';

/**
 * DomeGallery — 3D curved image dome (React Bits DomeGallery, JS-CSS fallback
 * (React Bits JS-CSS version), ported to TypeScript and extended for JAAGO):
 *
 *  • Drag left/right → rotate the dome; drag up/down → tilt (clamped)
 *  • Release → inertia coast, then the dome settles
 *  • Continuous slow auto-rotation left → right (pauses while dragging / viewing)
 *  • Mouse move → subtle parallax tilt toward the cursor
 *  • Scroll → zoom in/out (after clicking into the dome, so page scroll isn't hijacked)
 *  • Click an image → enlarged lightbox with caption; close via ✕, scrim click or Esc
 */

export interface DomeImage {
  src: string;
  alt?: string;
  title?: string;
  category?: string;
  description?: string;
}

export interface DomeGalleryProps {
  images: Array<string | DomeImage>;
  fit?: number;
  fitBasis?: 'auto' | 'min' | 'max' | 'width' | 'height';
  minRadius?: number;
  maxRadius?: number;
  padFactor?: number;
  overlayBlurColor?: string;
  maxVerticalRotationDeg?: number;
  dragSensitivity?: number;
  enlargeTransitionMs?: number;
  segments?: number;
  dragDampening?: number;
  /** @deprecated the viewer is now a compact card sized by CSS; kept so existing callers still type-check */
  openedImageWidth?: string;
  openedImageHeight?: string;
  imageBorderRadius?: string;
  openedImageBorderRadius?: string;
  grayscale?: boolean;
  /** Auto-rotation speed in degrees/second (positive = left → right). 0 disables. */
  autoRotateSpeed?: number;
  /** Max parallax tilt (deg) applied toward the cursor. 0 disables. */
  parallaxStrength?: number;
  /** Enable wheel zoom. */
  zoomOnScroll?: boolean;
  minZoom?: number;
  maxZoom?: number;
  className?: string;
}

interface DomeItem extends DomeImage {
  x: number;
  y: number;
  sizeX: number;
  sizeY: number;
}

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
const wrapAngleSigned = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

function normalizeImages(images: Array<string | DomeImage>): DomeImage[] {
  return images
    .map((img) => (typeof img === 'string' ? { src: img } : img))
    .filter((img) => Boolean(img?.src))
    .map((img) => ({ ...img, alt: img.alt || img.title || 'Gallery image' }));
}

function buildItems(pool: DomeImage[], segments: number): DomeItem[] {
  const columns = Math.max(8, Math.floor(segments));
  const startX = -((columns - 1) * 2) / 2;
  const evenRows = [-4, -2, 0, 2, 4];
  const oddRows = [-3, -1, 1, 3, 5];
  const coords = Array.from({ length: columns }, (_, col) =>
    (col % 2 === 0 ? evenRows : oddRows).map((y) => ({ x: startX + col * 2, y, sizeX: 2, sizeY: 2 }))
  ).flat();

  if (!pool.length) return coords.map((c) => ({ ...c, src: '' }));
  return coords.map((c, i) => ({ ...c, ...pool[i % pool.length] }));
}

export default function DomeGallery({
  images,
  fit = 0.5,
  fitBasis = 'auto',
  minRadius = 600,
  maxRadius = Number.POSITIVE_INFINITY,
  padFactor = 0.25,
  overlayBlurColor = '#120f17',
  maxVerticalRotationDeg = 5,
  dragSensitivity = 20,
  enlargeTransitionMs = 300,
  segments = 35,
  dragDampening = 0.8,
  imageBorderRadius = '30px',
  openedImageBorderRadius = '30px',
  grayscale = true,
  autoRotateSpeed = 3,
  parallaxStrength = 2.5,
  zoomOnScroll = true,
  minZoom = 0.8,
  maxZoom = 1.6,
  className = '',
}: DomeGalleryProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sphereRef = useRef<HTMLDivElement>(null);

  // Mutable animation state (kept out of React state to avoid re-renders per frame)
  const rot = useRef({ x: 0, y: 0 });
  const vel = useRef({ x: 0, y: 0 });
  const parallax = useRef({ tx: 0, ty: 0, x: 0, y: 0 });
  const zoom = useRef({ target: 1, value: 1 });
  const visible = useRef(true);
  const engaged = useRef(false);
  const drag = useRef({
    active: false,
    moved: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startRotX: 0,
    startRotY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    vx: 0,
    vy: 0,
  });

  const [selected, setSelected] = useState<DomeItem | null>(null);
  const [zoomHint, setZoomHint] = useState(false);
  const selectedRef = useRef<DomeItem | null>(null);
  selectedRef.current = selected;

  const items = useMemo(() => buildItems(normalizeImages(images), segments), [images, segments]);

  const reduceMotion = useMemo(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    []
  );

  const applyTransform = useCallback(() => {
    const sphere = sphereRef.current;
    if (sphere) {
      const p = parallax.current;
      sphere.style.transform = `translateZ(calc(var(--radius) * -1)) rotateX(${rot.current.x + p.y}deg) rotateY(${
        rot.current.y + p.x
      }deg)`;
    }
    if (stageRef.current) stageRef.current.style.transform = `scale(${zoom.current.value})`;
  }, []);

  /* ── Geometry (radius from container size) ── */
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const update = (width: number, height: number) => {
      const w = Math.max(1, width);
      const h = Math.max(1, height);
      const smallest = Math.min(w, h);
      const largest = Math.max(w, h);
      let basis: number;
      if (fitBasis === 'width') basis = w;
      else if (fitBasis === 'height') basis = h;
      else if (fitBasis === 'max') basis = largest;
      else if (fitBasis === 'min') basis = smallest;
      else basis = w / h >= 1.3 ? w : smallest;

      const radius = clamp(Math.min(basis * fit, h * 1.35), minRadius, maxRadius);
      root.style.setProperty('--radius', `${Math.round(radius)}px`);
      root.style.setProperty('--viewer-pad', `${Math.round(Math.max(8, smallest * padFactor))}px`);
    };

    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) update(r.width, r.height);
    });
    ro.observe(root);
    const rect = root.getBoundingClientRect();
    update(rect.width, rect.height);
    applyTransform();
    return () => ro.disconnect();
  }, [applyTransform, fit, fitBasis, minRadius, maxRadius, padFactor]);

  /* ── Only animate while on screen ── */
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const io = new IntersectionObserver((entries) => {
      visible.current = entries.some((e) => e.isIntersecting);
    });
    io.observe(root);
    return () => io.disconnect();
  }, []);

  /* ── Main animation loop: inertia → auto-rotate, parallax + zoom easing ── */
  useEffect(() => {
    const damp = clamp(dragDampening, 0, 1);
    const friction = 0.91 + damp * 0.075;
    const stopAt = 0.012 + (1 - damp) * 0.025;
    let frame = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;

      if (visible.current) {
        const d = drag.current;
        const v = vel.current;
        if (!d.active) {
          if (Math.abs(v.x) > stopAt || Math.abs(v.y) > stopAt) {
            // Inertia coast after release
            rot.current = {
              x: clamp(rot.current.x - v.y, -maxVerticalRotationDeg, maxVerticalRotationDeg),
              y: wrapAngleSigned(rot.current.y + v.x),
            };
            v.x *= friction;
            v.y *= friction;
          } else {
            v.x = 0;
            v.y = 0;
            if (autoRotateSpeed && !selectedRef.current) {
              // Slow ambient spin is part of the brief, so it keeps running under
              // prefers-reduced-motion — just at half speed (parallax is disabled there).
              const speed = reduceMotion ? autoRotateSpeed * 0.5 : autoRotateSpeed;
              rot.current.y = wrapAngleSigned(rot.current.y + (speed * dt) / 1000);
              // Gently settle vertical tilt back to level
              rot.current.x *= 0.985;
            }
          }
        }

        const p = parallax.current;
        p.x += (p.tx - p.x) * 0.06;
        p.y += (p.ty - p.y) * 0.06;
        const z = zoom.current;
        z.value += (z.target - z.value) * 0.12;
        applyTransform();
      }
      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [applyTransform, autoRotateSpeed, dragDampening, maxVerticalRotationDeg, reduceMotion]);

  /* ── Wheel zoom (only after the user clicks into the dome) ── */
  useEffect(() => {
    const main = mainRef.current;
    if (!main || !zoomOnScroll) return;
    const onWheel = (e: WheelEvent) => {
      if (selectedRef.current) return;
      if (!engaged.current && !e.ctrlKey) {
        setZoomHint(true);
        return; // let the page scroll normally
      }
      const z = zoom.current;
      const next = clamp(z.target * (e.deltaY > 0 ? 0.92 : 1.08), minZoom, maxZoom);
      // At a limit and pushing further → release the wheel back to the page
      if (next === z.target) return;
      e.preventDefault();
      z.target = next;
    };
    main.addEventListener('wheel', onWheel, { passive: false });
    return () => main.removeEventListener('wheel', onWheel);
  }, [zoomOnScroll, minZoom, maxZoom]);

  useEffect(() => {
    if (!zoomHint) return;
    const t = setTimeout(() => setZoomHint(false), 1800);
    return () => clearTimeout(t);
  }, [zoomHint]);

  /* ── Esc closes the viewer ── */
  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  /* ── Pointer handlers ── */
  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (selected || e.button > 0) return;
    engaged.current = true;
    vel.current = { x: 0, y: 0 };
    const d = drag.current;
    Object.assign(d, {
      active: true,
      moved: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startRotX: rot.current.x,
      startRotY: rot.current.y,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: performance.now(),
      vx: 0,
      vy: 0,
    });
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    // Cursor parallax (mouse / pen only)
    if (e.pointerType !== 'touch' && parallaxStrength && !reduceMotion) {
      const rect = e.currentTarget.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      parallax.current.tx = nx * parallaxStrength;
      parallax.current.ty = -ny * parallaxStrength * 0.6;
    }

    const d = drag.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) > 4) {
      d.moved = true;
      // Capture only once it's a real drag, so plain clicks still reach the image buttons
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    if (!d.moved) return;

    const sens = Math.max(1, dragSensitivity);
    rot.current = {
      x: clamp(d.startRotX - dy / sens, -maxVerticalRotationDeg, maxVerticalRotationDeg),
      y: wrapAngleSigned(d.startRotY + dx / sens),
    };
    const now = performance.now();
    const elapsed = Math.max(1, now - d.lastTime);
    d.vx = ((e.clientX - d.lastX) / sens / elapsed) * 16;
    d.vy = ((e.clientY - d.lastY) / sens / elapsed) * 16;
    d.lastX = e.clientX;
    d.lastY = e.clientY;
    d.lastTime = now;
  };

  const finishPointer = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    if (d.moved) {
      // Hand off to the loop's inertia; dome settles smoothly
      vel.current = { x: clamp(d.vx, -1.5, 1.5), y: clamp(d.vy, -1.5, 1.5) };
    }
    // Keep `moved` through the click that follows pointerup
    requestAnimationFrame(() => {
      d.moved = false;
    });
  };

  const onPointerLeave = () => {
    parallax.current.tx = 0;
    parallax.current.ty = 0;
    engaged.current = false;
  };

  const openImage = (item: DomeItem) => {
    if (drag.current.moved || !item.src) return;
    setSelected(item);
  };

  const rootStyle = {
    '--segments-x': Math.max(8, Math.floor(segments)),
    // Same count both ways (as in React Bits) → square tiles in an equatorial band
    '--segments-y': Math.max(8, Math.floor(segments)),
    '--overlay-blur-color': overlayBlurColor,
    '--tile-radius': imageBorderRadius,
    '--opened-image-radius': openedImageBorderRadius,
    '--image-filter': grayscale ? 'grayscale(1)' : 'none',
    '--enlarge-duration': `${enlargeTransitionMs}ms`,
  } as React.CSSProperties;

  return (
    <div
      ref={rootRef}
      className={`sphere-root ${className}`.trim()}
      data-enlarging={selected ? 'true' : 'false'}
      style={rootStyle}
    >
      <main
        ref={mainRef}
        className="sphere-main"
        aria-label="Interactive image dome. Drag to rotate, click an image to enlarge."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onPointerLeave={onPointerLeave}
      >
        <div ref={stageRef} className="stage">
          <div ref={sphereRef} className="sphere">
            {items.map((item, i) => (
              <div
                className="item"
                key={`${item.x}-${item.y}-${i}`}
                style={
                  {
                    '--offset-x': item.x,
                    '--offset-y': item.y,
                    '--item-size-x': item.sizeX,
                    '--item-size-y': item.sizeY,
                  } as React.CSSProperties
                }
              >
                <button
                  className="item__image"
                  type="button"
                  onClick={() => openImage(item)}
                  aria-label={`Enlarge ${item.alt || 'gallery image'}`}
                  tabIndex={item.src ? 0 : -1}
                  disabled={!item.src}
                >
                  {item.src && <img src={item.src} alt={item.alt} draggable={false} loading="lazy" />}
                </button>
              </div>
            ))}
          </div>
        </div>
        <div className="overlay" aria-hidden="true" />
        <div className="overlay--blur" aria-hidden="true" />
        <div className="edge-fade edge-fade--top" aria-hidden="true" />
        <div className="edge-fade edge-fade--bottom" aria-hidden="true" />
        {zoomOnScroll && (
          <div className={`dome-zoom-hint${zoomHint ? ' is-visible' : ''}`} aria-hidden="true">
            Click the dome, then scroll to zoom
          </div>
        )}
      </main>

      {selected && (
        <div className="viewer" role="dialog" aria-modal="true" aria-label={selected.title || selected.alt}>
          <button className="scrim" type="button" aria-label="Close enlarged image" onClick={() => setSelected(null)} />
          {/* a compact photo card: the picture (shown whole) above a white caption panel */}
          <div className="frame dome-viewer-card">
            <div className="enlarge">
              <div className="dome-viewer-media">
                <img decoding="async" src={selected.src} alt={selected.alt} />
              </div>
              <button type="button" className="dome-viewer-close" onClick={() => setSelected(null)} aria-label="Close" data-no-squash>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
              </button>
              {(selected.title || selected.description || selected.category) && (
                <div className="dome-viewer-caption">
                  {selected.category && <span className="dome-viewer-category">{selected.category}</span>}
                  {selected.title && <strong>{selected.title}</strong>}
                  {selected.description && <p>{selected.description}</p>}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
