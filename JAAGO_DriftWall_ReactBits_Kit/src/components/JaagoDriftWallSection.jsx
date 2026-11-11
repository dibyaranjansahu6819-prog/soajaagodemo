import DriftWall from './DriftWall';
import jaagoDriftWallItems from '../data/jaagoDriftWallItems';
import './JaagoDriftWallSection.css';

/**
 * Standalone JAAGO photo showcase. In the live site, place this in the
 * community-stories/photo-showcase area rather than over the existing hero
 * kinetic background or the dedicated submission gallery.
 */
export default function JaagoDriftWallSection() {
  return (
    <section className="jaago-drift-section" aria-labelledby="jaago-drift-title">
      <div className="jaago-drift-section__inner">
        <header className="jaago-drift-section__intro">
          <p className="jaago-drift-section__eyebrow">JAAGO · COMMUNITY IN ACTION</p>
          <h2 id="jaago-drift-title">Every moment moves us forward.</h2>
          <p className="jaago-drift-section__description">
            A living wall of the people, moments, and shared work behind every change.
          </p>
        </header>

        <div className="jaago-drift-wall-frame" style={{ height: 600 }}>
          <DriftWall
            items={jaagoDriftWallItems}
            columns={5}
            tileWidth={200}
            tileHeight={132}
            gap={18}
            tilt={16}
            turn={-14}
            perspective={1200}
            depth={120}
            speed={42}
            direction="up"
            variance={0.45}
            parallax={0.6}
            lift={64}
            fade={0.6}
            dim={0.55}
            overlayColor="#060010"
          />
        </div>
      </div>
    </section>
  );
}
