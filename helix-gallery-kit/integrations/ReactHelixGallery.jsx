import { useEffect, useRef } from 'react';
import HelixGallery from '../src/helix-gallery.js';
import '../src/helix-gallery.css';

const EMPTY_OPTIONS = Object.freeze({});

/**
 * React adapter. Keep `items` and `options` stable (e.g. define them outside
 * the component or memoize them) to avoid rebuilding the gallery on every render.
 */
export default function ReactHelixGallery({ items, options = EMPTY_OPTIONS, className = '' }) {
  const mountRef = useRef(null);

  useEffect(() => {
    if (!mountRef.current) return undefined;
    const gallery = new HelixGallery(mountRef.current, { ...options, items });
    return () => gallery.destroy();
  }, [items, options]);

  return <div ref={mountRef} className={`helix-gallery ${className}`} aria-hidden="true" />;
}
