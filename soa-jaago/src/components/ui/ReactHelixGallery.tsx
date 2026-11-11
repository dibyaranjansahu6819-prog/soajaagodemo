import { useEffect, useRef } from 'react';
import HelixGallery from './helix-gallery';
import type { HelixGalleryItem, HelixGalleryOptions } from './helix-gallery';
import './helix-gallery.css';

interface ReactHelixGalleryProps {
  items: HelixGalleryItem[];
  options?: HelixGalleryOptions;
  className?: string;
}

export default function ReactHelixGallery({ items, options, className = '' }: ReactHelixGalleryProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    if (!mountRef.current || !items.length) return undefined;
    const gallery = new HelixGallery(mountRef.current, { ...optionsRef.current, items });
    return () => {
      gallery.destroy();
    };
  }, [items]);

  return <div ref={mountRef} className={`helix-gallery ${className}`} aria-hidden="true" />;
}
