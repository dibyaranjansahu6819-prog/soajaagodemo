import DomeGallery from './components/DomeGallery';

export default function App() {
  return (
    <main className="demo-page">
      <header className="demo-heading">
        <span className="eyebrow">REACT BITS · JS + CSS</span>
        <h1>Dome Gallery</h1>
        <p>Drag to rotate. Select any image to open it.</p>
      </header>
      <section className="gallery-stage" aria-label="Dome gallery demo">
        <DomeGallery
          fit={0.5}
          minRadius={520}
          maxVerticalRotationDeg={5}
          dragSensitivity={20}
          segments={35}
          grayscale={false}
          overlayBlurColor="#080d18"
          imageBorderRadius="12px"
          openedImageWidth="min(76vw, 620px)"
          openedImageHeight="min(76vh, 620px)"
        />
      </section>
      <footer className="demo-footer">Dome Gallery · drag / click / explore</footer>
    </main>
  );
}
