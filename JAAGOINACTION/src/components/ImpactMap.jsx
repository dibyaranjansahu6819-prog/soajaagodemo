import { useEffect, useMemo } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import { initiatives, pillars } from '../data/initiatives.js';
import './ImpactMap.css';

function makePillarIcon(color) {
  return L.divIcon({
    className: 'jaago-marker-shell',
    html: `<span class="jaago-marker" style="--marker-color:${color}"><i></i></span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -12]
  });
}

function MapAutoFit({ points }) {
  const map = useMap();
  const pointsKey = points.map((p) => p.id).join('|');
  useEffect(() => {
    if (!points.length) return;
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
    map.fitBounds(bounds, { padding: [38, 38], maxZoom: 13, animate: true });
  }, [map, points, pointsKey]);
  return null;
}

export default function ImpactMap({ activePillar, onSelectPillar }) {
  const visibleInitiatives = useMemo(
    () => activePillar === 'all' ? initiatives : initiatives.filter((item) => item.pillar === activePillar),
    [activePillar]
  );
  const countFor = (pillarId) => initiatives.filter((item) => item.pillar === pillarId).length;

  return (
    <div className="impact-map-layout">
      <section className="impact-map-frame" aria-label="Interactive JAAGO initiative map">
        <div className="map-frame-topline">
          <div>
            <span className="map-kicker">JAAGO REACH</span>
            <h3>Impact Map <span>— Bhubaneswar Region</span></h3>
          </div>
          <span className="demo-data-pill"><i /> DEMO LOCATIONS</span>
        </div>
        <MapContainer
          center={[20.2961, 85.8245]}
          zoom={12}
          scrollWheelZoom
          zoomControl
          className="jaago-leaflet-map"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapAutoFit points={visibleInitiatives} />
          {visibleInitiatives.map((item) => {
            const pillar = pillars.find((p) => p.id === item.pillar);
            return (
              <Marker key={item.id} position={[item.lat, item.lng]} icon={makePillarIcon(pillar?.color || '#245BC1')}>
                <Popup className="jaago-map-popup">
                  <div className="map-popup-content">
                    <span style={{ color: pillar?.color }}>{pillar?.label}</span>
                    <strong>{item.title}</strong>
                    <small>{item.location}</small>
                    <p>{item.description}</p>
                    <em>Demo content · Replace with verified project details</em>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
        <div className="map-bottom-note">
          <span>Drag to explore</span><b>·</b><span>Scroll or use + / − to zoom</span><b>·</b><span>{visibleInitiatives.length} sample pins</span>
        </div>
      </section>

      <aside className="pillar-panel" aria-label="Map pillar filters">
        <div className="pillar-panel-heading">
          <div>
            <span className="map-kicker">EXPLORE BY THEME</span>
            <h3>Pillars</h3>
          </div>
          <span className="pillar-count">06</span>
        </div>
        <button
          type="button"
          className={`pillar-filter ${activePillar === 'all' ? 'is-active' : ''}`}
          onClick={() => onSelectPillar('all')}
        >
          <span className="pillar-dot" style={{ '--pillar-color': '#245BC1' }} />
          <span>All initiatives</span><small>{initiatives.length}</small>
        </button>
        {pillars.map((pillar) => (
          <button
            type="button"
            key={pillar.id}
            className={`pillar-filter ${activePillar === pillar.id ? 'is-active' : ''}`}
            onClick={() => onSelectPillar(activePillar === pillar.id ? 'all' : pillar.id)}
          >
            <span className="pillar-dot" style={{ '--pillar-color': pillar.color }} />
            <span>{pillar.label}</span><small>{countFor(pillar.id)}</small>
          </button>
        ))}
        <div className="pillar-panel-footnote">
          <span className="footnote-symbol">↗</span>
          <p>Select a pillar to filter the map pins. Select it again to show all.</p>
        </div>
      </aside>
    </div>
  );
}
