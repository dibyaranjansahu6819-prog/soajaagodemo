import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './DomeGallery.css';

const DEFAULT_IMAGES = [
  {
    src: 'https://images.unsplash.com/photo-1755331039789-7e5680e26e8f?q=80&w=774&auto=format&fit=crop',
    alt: 'Abstract art'
  },
  {
    src: 'https://images.unsplash.com/photo-1755569309049-98410b94f66d?q=80&w=772&auto=format&fit=crop',
    alt: 'Modern sculpture'
  },
  {
    src: 'https://images.unsplash.com/photo-1755497595318-7e5e3523854f?q=80&w=774&auto=format&fit=crop',
    alt: 'Digital artwork'
  },
  {
    src: 'https://images.unsplash.com/photo-1755353985163-c2a0fe5ac3d8?q=80&w=774&auto=format&fit=crop',
    alt: 'Contemporary art'
  },
  {
    src: 'https://images.unsplash.com/photo-1745965976680-d00be7dc0377?q=80&w=774&auto=format&fit=crop',
    alt: 'Geometric pattern'
  },
  {
    src: 'https://images.unsplash.com/photo-1752588975228-21f44630bb3c?q=80&w=774&auto=format&fit=crop',
    alt: 'Textured surface'
  }
];

const DEFAULTS = {
  fit: 0.5,
  fitBasis: 'auto',
  minRadius: 600,
  maxRadius: Number.POSITIVE_INFINITY,
  padFactor: 0.25,
  overlayBlurColor: '#120f17',
  maxVerticalRotationDeg: 5,
  dragSensitivity: 20,
  enlargeTransitionMs: 300,
  segments: 35,
  dragDampening: 0.8,
  openedImageWidth: '400px',
  openedImageHeight: '400px',
  imageBorderRadius: '30px',
  openedImageBorderRadius: '30px',
  grayscale: true
};

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const wrapAngleSigned = (degrees) => {
  const angle = (((degrees + 180) % 360) + 360) % 360;
  return angle - 180;
};

function normalizeImages(images) {
  return (images?.length ? images : DEFAULT_IMAGES)
    .map((image) => (typeof image === 'string' ? { src: image, alt: '' } : image))
    .filter((image) => image?.src)
    .map((image) => ({ src: image.src, alt: image.alt || 'Gallery image' }));
}

function buildItems(imagePool, segments) {
  const columns = Math.max(8, Math.floor(segments));
  const startX = -((columns - 1) * 2) / 2;
  const evenRows = [-4, -2, 0, 2, 4];
  const oddRows = [-3, -1, 1, 3, 5];
  const coordinates = Array.from({ length: columns }, (_, column) => {
    const rows = column % 2 === 0 ? evenRows : oddRows;
    return rows.map((y) => ({
      x: startX + column * 2,
      y,
      sizeX: 2,
      sizeY: 2
    }));
  }).flat();

  if (!imagePool.length) {
    return coordinates.map((coordinate) => ({ ...coordinate, src: '', alt: '' }));
  }

  return coordinates.map((coordinate, index) => ({
    ...coordinate,
    ...imagePool[index % imagePool.length]
  }));
}

/**
 * DomeGallery
 *
 * An interactive image dome inspired by the React Bits DomeGallery component.
 * Images can be passed as URL strings or as { src, alt } objects.
 */
export default function DomeGallery({
  images = DEFAULT_IMAGES,
  fit = DEFAULTS.fit,
  fitBasis = DEFAULTS.fitBasis,
  minRadius = DEFAULTS.minRadius,
  maxRadius = DEFAULTS.maxRadius,
  padFactor = DEFAULTS.padFactor,
  overlayBlurColor = DEFAULTS.overlayBlurColor,
  maxVerticalRotationDeg = DEFAULTS.maxVerticalRotationDeg,
  dragSensitivity = DEFAULTS.dragSensitivity,
  enlargeTransitionMs = DEFAULTS.enlargeTransitionMs,
  segments = DEFAULTS.segments,
  dragDampening = DEFAULTS.dragDampening,
  openedImageWidth = DEFAULTS.openedImageWidth,
  openedImageHeight = DEFAULTS.openedImageHeight,
  imageBorderRadius = DEFAULTS.imageBorderRadius,
  openedImageBorderRadius = DEFAULTS.openedImageBorderRadius,
  grayscale = DEFAULTS.grayscale,
  className = ''
}) {
  const rootRef = useRef(null);
  const sphereRef = useRef(null);
  const rotationRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef({
    active: false,
    moved: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startRotationX: 0,
    startRotationY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    velocityX: 0,
    velocityY: 0
  });
  const inertiaFrameRef = useRef(null);
  const [selectedImage, setSelectedImage] = useState(null);

  const normalizedImages = useMemo(() => normalizeImages(images), [images]);
  const items = useMemo(
    () => buildItems(normalizedImages, segments),
    [normalizedImages, segments]
  );

  const applyTransform = useCallback((rotationX, rotationY) => {
    if (!sphereRef.current) return;
    sphereRef.current.style.transform =
      `translateZ(calc(var(--radius) * -1)) rotateX(${rotationX}deg) rotateY(${rotationY}deg)`;
  }, []);

  const stopInertia = useCallback(() => {
    if (inertiaFrameRef.current !== null) {
      cancelAnimationFrame(inertiaFrameRef.current);
      inertiaFrameRef.current = null;
    }
  }, []);

  const startInertia = useCallback((velocityX, velocityY) => {
    stopInertia();
    const dampening = clamp(Number(dragDampening) || 0, 0, 1);
    const friction = 0.91 + dampening * 0.075;
    const stopThreshold = 0.012 + (1 - dampening) * 0.025;
    let vx = clamp(velocityX, -1.5, 1.5) * 16;
    let vy = clamp(velocityY, -1.5, 1.5) * 16;
    let frames = 0;
    const maxFrames = 90 + Math.round(dampening * 240);

    const step = () => {
      vx *= friction;
      vy *= friction;
      frames += 1;

      if (frames > maxFrames || (Math.abs(vx) < stopThreshold && Math.abs(vy) < stopThreshold)) {
        inertiaFrameRef.current = null;
        return;
      }

      const nextX = clamp(
        rotationRef.current.x - vy,
        -maxVerticalRotationDeg,
        maxVerticalRotationDeg
      );
      const nextY = wrapAngleSigned(rotationRef.current.y + vx);
      rotationRef.current = { x: nextX, y: nextY };
      applyTransform(nextX, nextY);
      inertiaFrameRef.current = requestAnimationFrame(step);
    };

    inertiaFrameRef.current = requestAnimationFrame(step);
  }, [applyTransform, dragDampening, maxVerticalRotationDeg, stopInertia]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const updateGeometry = (width, height) => {
      const safeWidth = Math.max(1, width);
      const safeHeight = Math.max(1, height);
      const smallest = Math.min(safeWidth, safeHeight);
      const largest = Math.max(safeWidth, safeHeight);
      let basis;

      if (fitBasis === 'width') basis = safeWidth;
      else if (fitBasis === 'height') basis = safeHeight;
      else if (fitBasis === 'max') basis = largest;
      else if (fitBasis === 'min') basis = smallest;
      else basis = safeWidth / safeHeight >= 1.3 ? safeWidth : smallest;

      const heightGuard = safeHeight * 1.35;
      let radius = Math.min(basis * fit, heightGuard);
      radius = clamp(radius, minRadius, maxRadius);
      const viewerPadding = Math.max(8, smallest * padFactor);

      root.style.setProperty('--radius', `${Math.round(radius)}px`);
      root.style.setProperty('--viewer-pad', `${Math.round(viewerPadding)}px`);
      root.style.setProperty('--segments-x', String(Math.max(8, Math.floor(segments))));
      root.style.setProperty('--segments-y', '10');
      root.style.setProperty('--overlay-blur-color', overlayBlurColor);
      root.style.setProperty('--tile-radius', imageBorderRadius);
      root.style.setProperty('--opened-image-radius', openedImageBorderRadius);
      root.style.setProperty('--image-filter', grayscale ? 'grayscale(1)' : 'none');
      root.style.setProperty('--enlarge-duration', `${enlargeTransitionMs}ms`);
    };

    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) updateGeometry(rect.width, rect.height);
    });

    observer.observe(root);
    const initialRect = root.getBoundingClientRect();
    updateGeometry(initialRect.width, initialRect.height);
    applyTransform(rotationRef.current.x, rotationRef.current.y);

    return () => observer.disconnect();
  }, [
    applyTransform,
    fit,
    fitBasis,
    minRadius,
    maxRadius,
    padFactor,
    overlayBlurColor,
    segments,
    imageBorderRadius,
    openedImageBorderRadius,
    grayscale,
    enlargeTransitionMs
  ]);

  useEffect(() => {
    applyTransform(rotationRef.current.x, rotationRef.current.y);
  }, [applyTransform]);

  useEffect(() => {
    if (!selectedImage) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setSelectedImage(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedImage]);

  useEffect(() => () => stopInertia(), [stopInertia]);

  const handlePointerDown = useCallback((event) => {
    if (selectedImage || event.button > 0) return;
    stopInertia();
    const drag = dragRef.current;
    drag.active = true;
    drag.moved = false;
    drag.pointerId = event.pointerId;
    drag.startX = event.clientX;
    drag.startY = event.clientY;
    drag.startRotationX = rotationRef.current.x;
    drag.startRotationY = rotationRef.current.y;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    drag.lastTime = performance.now();
    drag.velocityX = 0;
    drag.velocityY = 0;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }, [selectedImage, stopInertia]);

  const handlePointerMove = useCallback((event) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (Math.abs(deltaX) + Math.abs(deltaY) > 4) drag.moved = true;

    const sensitivity = Math.max(1, Number(dragSensitivity) || 20);
    const nextX = clamp(
      drag.startRotationX - deltaY / sensitivity,
      -maxVerticalRotationDeg,
      maxVerticalRotationDeg
    );
    const nextY = wrapAngleSigned(drag.startRotationY + deltaX / sensitivity);

    const now = performance.now();
    const elapsed = Math.max(1, now - drag.lastTime);
    drag.velocityX = ((event.clientX - drag.lastX) / sensitivity) / elapsed * 16;
    drag.velocityY = ((event.clientY - drag.lastY) / sensitivity) / elapsed * 16;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    drag.lastTime = now;

    rotationRef.current = { x: nextX, y: nextY };
    applyTransform(nextX, nextY);
  }, [applyTransform, dragSensitivity, maxVerticalRotationDeg]);

  const finishPointer = useCallback((event) => {
    const drag = dragRef.current;
    if (!drag.active || (event?.pointerId != null && drag.pointerId !== event.pointerId)) return;
    drag.active = false;
    drag.pointerId = null;

    if (drag.moved) {
      startInertia(drag.velocityX, drag.velocityY);
    }

    // Keep the moved flag through the browser's following click event.
    requestAnimationFrame(() => {
      drag.moved = false;
    });
  }, [startInertia]);

  const openImage = useCallback((image) => {
    if (dragRef.current.moved) return;
    setSelectedImage(image);
  }, []);

  const handleImageKeyDown = useCallback((event, image) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openImage(image);
    }
  }, [openImage]);

  return (
    <div
      ref={rootRef}
      className={`sphere-root ${className}`.trim()}
      data-enlarging={selectedImage ? 'true' : 'false'}
      style={{
        '--segments-x': Math.max(8, Math.floor(segments)),
        '--segments-y': 10,
        '--overlay-blur-color': overlayBlurColor,
        '--tile-radius': imageBorderRadius,
        '--opened-image-radius': openedImageBorderRadius,
        '--image-filter': grayscale ? 'grayscale(1)' : 'none',
        '--enlarge-duration': `${enlargeTransitionMs}ms`
      }}
    >
      <main
        className="sphere-main"
        aria-label="Interactive image dome. Drag to rotate and select an image to enlarge."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onLostPointerCapture={finishPointer}
      >
        <div className="stage">
          <div ref={sphereRef} className="sphere">
            {items.map((item, index) => (
              <div
                className="item"
                key={`${item.x}-${item.y}-${index}`}
                style={{
                  '--offset-x': item.x,
                  '--offset-y': item.y,
                  '--item-size-x': item.sizeX,
                  '--item-size-y': item.sizeY
                }}
              >
                <button
                  className="item__image"
                  type="button"
                  onClick={() => openImage(item)}
                  onKeyDown={(event) => handleImageKeyDown(event, item)}
                  aria-label={`Enlarge ${item.alt || 'gallery image'}`}
                  tabIndex={item.src ? 0 : -1}
                  disabled={!item.src}
                >
                  {item.src && (
                    <img src={item.src} alt={item.alt} draggable="false" loading="lazy" />
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
        <div className="overlay" aria-hidden="true" />
        <div className="overlay--blur" aria-hidden="true" />
        <div className="edge-fade edge-fade--top" aria-hidden="true" />
        <div className="edge-fade edge-fade--bottom" aria-hidden="true" />
      </main>

      {selectedImage && (
        <div className="viewer" role="dialog" aria-modal="true" aria-label={selectedImage.alt || 'Enlarged gallery image'}>
          <button
            className="scrim"
            type="button"
            aria-label="Close enlarged image"
            onClick={() => setSelectedImage(null)}
          />
          <div
            className="frame"
            onClick={(event) => event.stopPropagation()}
            style={{ width: openedImageWidth, height: openedImageHeight }}
          >
            <div className="enlarge">
              <img src={selectedImage.src} alt={selectedImage.alt || 'Enlarged gallery image'} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export { DEFAULT_IMAGES };
