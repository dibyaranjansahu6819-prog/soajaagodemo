import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { DomeImage } from '../ui/DomeGallery';
import { lazyClient } from '../../lib/clientOnly';
import { useGallery } from '../../lib/publicData';
import './SubmissionGallery.css';

// The 3D dome (~500 elements, pointer + rotation loops) is far below the fold: it is built only
// when the section nears the viewport. The section, heading and #gallery anchor are always there,
// and the frame keeps its height, so nothing shifts.
const DomeGallery = lazyClient(() => import('../ui/DomeGallery'), { whenVisible: true, loader: true, placeholderClassName: 'sg-dome-placeholder' });

export default function SubmissionGallery() {
  const { data: GALLERY_ITEMS } = useGallery();
  // Same image collection the DriftWall used, mapped to DomeGallery's { src, alt, … } shape
  const domeImages = useMemo<DomeImage[]>(
    () =>
      GALLERY_ITEMS.filter((d) => d.placement !== 'page').map((d) => ({
        src: d.image,
        alt: d.title,
        title: d.title,
        category: d.category,
        description: d.description
      })),
    [GALLERY_ITEMS]
  );

  return (
    <section className="sg-driftwall" id="gallery" aria-label="Submission Gallery">
      <div className="sg-driftwall__heading">
        <div>
          <h2 data-word-slide>Submission Gallery</h2>
          <p>Moments of change. Real people. Real impact.</p>
        </div>
        <Link to="/gallery" className="sg-driftwall__view-all">
          View Full Gallery <span aria-hidden="true">→</span>
        </Link>
      </div>

      {/* 3D Dome Gallery — auto-rotates left → right, drag / click / scroll to explore */}
      <div className="sg-dome__frame">
        {domeImages.length > 0 && <DomeGallery
          images={domeImages}
          fit={0.55}
          minRadius={560}
          maxVerticalRotationDeg={8}
          dragSensitivity={20}
          dragDampening={0.8}
          // phones: fewer, larger tiles (about a third of the elements), so the dome spins smoothly on a phone GPU.
          // DomeGallery renders only in the browser, so window is available whenever this prop is used.
          segments={typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches ? 20 : 34}
          grayscale={false}
          overlayBlurColor="transparent"
          imageBorderRadius="14px"
          openedImageBorderRadius="28px"
          openedImageWidth="100%"
          openedImageHeight="100%"
          autoRotateSpeed={3.2}
          parallaxStrength={2.5}
          zoomOnScroll
        />}
      </div>

      <p className="sg-driftwall__hint">
        Drag to spin the dome · Click any photo for details · Click in, then scroll to zoom
      </p>
    </section>
  );
}
