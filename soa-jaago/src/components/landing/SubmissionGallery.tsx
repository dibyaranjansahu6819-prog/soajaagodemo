import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import DomeGallery from '../ui/DomeGallery';
import type { DomeImage } from '../ui/DomeGallery';
import { GALLERY_ITEMS } from '../../data/galleryData';
import './SubmissionGallery.css';

export default function SubmissionGallery() {
  // Same image collection the DriftWall used, mapped to DomeGallery's { src, alt, … } shape
  const domeImages = useMemo<DomeImage[]>(
    () =>
      GALLERY_ITEMS.map((d) => ({
        src: d.image,
        alt: d.title,
        title: d.title,
        category: d.category,
        description: d.description
      })),
    []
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
        <DomeGallery
          images={domeImages}
          fit={0.55}
          minRadius={560}
          maxVerticalRotationDeg={8}
          dragSensitivity={20}
          dragDampening={0.8}
          segments={34}
          grayscale={false}
          overlayBlurColor="#f1f5f9"
          imageBorderRadius="14px"
          openedImageBorderRadius="20px"
          openedImageWidth="min(78vw, 640px)"
          openedImageHeight="min(70vh, 560px)"
          autoRotateSpeed={3.2}
          parallaxStrength={2.5}
          zoomOnScroll
        />
      </div>

      <p className="sg-driftwall__hint">
        Drag to spin the dome · Click any photo for details · Click in, then scroll to zoom
      </p>
    </section>
  );
}
