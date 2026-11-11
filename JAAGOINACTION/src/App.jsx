import JaagoImpactSection from './components/JaagoImpactSection.jsx';

export default function App() {
  return (
    <main className="demo-page">
      <div className="demo-topline">
        <div className="demo-brand-mark" aria-hidden="true">J</div>
        <div>
          <strong>JAAGO</strong>
          <span>Impact in action</span>
        </div>
        <span className="demo-label">COMPONENT PREVIEW</span>
      </div>
      <JaagoImpactSection />
      <footer className="demo-footer">
        Map tiles © OpenStreetMap contributors · Demo initiative markers are illustrative only.
      </footer>
    </main>
  );
}
