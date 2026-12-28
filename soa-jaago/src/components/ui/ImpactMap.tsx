import { useEffect, useMemo, useRef, useCallback } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import 'leaflet/dist/leaflet.css';
import { useInitiatives, usePillars } from '../../lib/publicData';
import type { InitiativeItem } from '../../data/initiatives';
import { SnapNumber } from '../../lib/snap';
import './ImpactMap.css';

gsap.registerPlugin(ScrollTrigger);

function makePillarIcon(color: string) {
  return L.divIcon({
    className: 'jaago-marker-shell',
    html: `<span class="jaago-marker" style="--marker-color:${color}"><i></i></span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -12]
  });
}

function MapAutoFit({ points }: { points: InitiativeItem[] }) {
  const map = useMap();
  const pointsKey = points.map((p) => p.id).join('|');

  useEffect(() => {
    if (!points.length) return;
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
    map.fitBounds(bounds, { padding: [38, 38], maxZoom: 13, animate: true });
  }, [map, points, pointsKey]);

  return null;
}

interface ImpactMapProps {
  activePillar: string;
  onSelectPillar: (pillar: string) => void;
}

export default function ImpactMap({ activePillar, onSelectPillar }: ImpactMapProps) {
  // loaded only in the browser (lazyClient), so matchMedia is available
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const panelRef = useRef<HTMLDivElement>(null);
  const { data: initiatives } = useInitiatives();
  const { data: pillars } = usePillars();

  const visibleInitiatives = useMemo(
    () => (activePillar === 'all' ? initiatives : initiatives.filter((item) => item.pillar === activePillar)),
    [activePillar, initiatives]
  );

  // Intro staggered entrance for the 6 Explore by Theme cards when visible
  useEffect(() => {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || !panelRef.current) return;

    const ctx = gsap.context(() => {
      const items = panelRef.current?.querySelectorAll('.pillar-filter');
      if (!items || items.length === 0) return;

      gsap.fromTo(
        items,
        { opacity: 0, x: 14 },
        {
          opacity: 1,
          x: 0,
          duration: 0.45,
          stagger: 0.05,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: panelRef.current,
            start: 'top 85%',
            once: true
          }
        }
      );
    }, panelRef);

    return () => {
      ctx.revert();
    };
  }, []);

  // MagicBento interaction handlers
  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const filter = (e.target as HTMLElement).closest('.pillar-filter') as HTMLElement | null;
    if (!filter) return;
    const rect = filter.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    filter.style.setProperty('--pointer-x', `${x}px`);
    filter.style.setProperty('--pointer-y', `${y}px`);
    filter.dataset.pointerActive = 'true';
  }, []);

  const handlePointerLeave = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const filters = e.currentTarget.querySelectorAll('.pillar-filter');
    filters.forEach((f) => delete (f as HTMLElement).dataset.pointerActive);
  }, []);

  const handleClickCapture = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const filter = (e.target as HTMLElement).closest('.pillar-filter') as HTMLElement | null;
    if (!filter) return;
    const rect = filter.getBoundingClientRect();
    const wave = document.createElement('span');
    wave.className = 'pillar-wave';
    wave.style.left = `${e.clientX - rect.left}px`;
    wave.style.top = `${e.clientY - rect.top}px`;
    filter.appendChild(wave);
    wave.addEventListener('animationend', () => wave.remove(), { once: true });
  }, []);

  return (
    <div className="impact-map-layout">
      <section
        className="impact-map-frame"
        aria-label="Interactive JAAGO initiative map"
      >
        <div className="map-frame-topline">
          <div>
            <span className="map-kicker">JAAGO REACH</span>
            <h3>
              Impact Map <span>— Bhubaneswar Region</span>
            </h3>
          </div>
          <span className="demo-data-pill">
            <i /> VERIFIED INITIATIVES
          </span>
        </div>

        <MapContainer
          center={[20.2961, 85.8245]}
          zoom={12}
          scrollWheelZoom={true}
          // touch screens: one finger scrolls the page (the map never traps it); pinch or + / − to zoom
          dragging={!touch}
          zoomControl={true}
          className="jaago-leaflet-map"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapAutoFit points={visibleInitiatives} />
          {visibleInitiatives.map((item) => {
            const pillar = pillars.find((p) => p.id === item.pillar);
            const color = pillar?.color || '#245BC1';
            return (
              <Marker key={item.id} position={[item.lat, item.lng]} icon={makePillarIcon(color)}>
                <Popup className="jaago-map-popup">
                  <div className="map-popup-content">
                    <span style={{ color }}>{pillar?.label || 'Initiative'}</span>
                    <strong>{item.title}</strong>
                    <small>{item.location}</small>
                    <p>{item.description}</p>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>

        <div className="map-bottom-note">
          <span>{touch ? 'Pinch to zoom' : 'Drag to explore'}</span>
          <b>·</b>
          <span>{touch ? 'Use + / − to zoom' : 'Scroll or use + / − to zoom'}</span>
          <b>·</b>
          <span>{visibleInitiatives.length} initiatives located</span>
        </div>
      </section>

      <aside className="pillar-panel" aria-label="Map pillar filters">
        <div className="pillar-panel-heading">
          <div>
            <span className="map-kicker">EXPLORE BY THEME</span>
            <h3>Pillars</h3>
          </div>
          <span className="pillar-count" title={`${pillars.length} pillars`}>
            {String(pillars.length).padStart(2, '0')}
          </span>
        </div>

        <div
          ref={panelRef}
          className="pillar-filters-list"
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onClickCapture={handleClickCapture}
        >
          {[{ id: 'all', label: 'All initiatives', color: '#245BC1' }, ...pillars].map((pillar, pi) => {
            const count = pillar.id === 'all' ? initiatives.length : initiatives.filter((i) => i.pillar === pillar.id).length;
            const share = initiatives.length ? Math.round((count / initiatives.length) * 100) : 0;
            const active = activePillar === pillar.id;
            return (
              <button
                type="button"
                key={pillar.id}
                className={`pillar-filter ${active ? 'is-active' : ''}`}
                aria-pressed={active}
                onClick={() => onSelectPillar(pillar.id === 'all' || active ? 'all' : pillar.id)}
                style={{ '--pillar-color': pillar.color, '--share': `${share}%` } as React.CSSProperties}
              >
                <span className="pillar-dot" aria-hidden="true" />
                <span className="pillar-filter__label">{pillar.label}</span>
                <small aria-label={`${count} initiatives`}><SnapNumber value={count} delayMs={pi * 50} /></small>
                <span className="pillar-share" aria-hidden="true" />
              </button>
            );
          })}
        </div>

        <div className="pillar-panel-footnote" aria-live="polite">
          <span className="footnote-symbol" aria-hidden="true">
            ✳
          </span>
          <p>
            {activePillar === 'all'
              ? `Showing all ${initiatives.length} initiatives. Pick a pillar to filter the map.`
              : `Showing ${initiatives.filter((i) => i.pillar === activePillar).length} of ${initiatives.length} · ${pillars.find((p) => p.id === activePillar)?.label ?? ''}. Tap again to clear.`}
          </p>
        </div>
      </aside>
    </div>
  );
}
