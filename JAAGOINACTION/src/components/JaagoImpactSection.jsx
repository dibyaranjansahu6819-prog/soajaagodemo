import { useState } from 'react';
import PillNav from './PillNav.jsx';
import ImpactMap from './ImpactMap.jsx';
import MagicBento, { MagicBentoCard } from './MagicBento.jsx';
import { pillars, initiatives } from '../data/initiatives.js';
import './JaagoImpactSection.css';

const navItems = [
  { label: 'Impact Map', href: '#impact-map' },
  { label: 'Our Growth', href: '#our-growth' },
  { label: 'Impact Overview', href: '#impact-overview' }
];

const pillarDescriptions = {
  education: 'Learning opportunities, mentoring and education-led community work.',
  environment: 'Community action for cleaner, greener and more resilient surroundings.',
  health: 'Health awareness, well-being and community healthcare initiatives.',
  rural: 'Partnerships and programmes that support rural communities.',
  community: 'Local support, inclusion and volunteer-led community welfare.',
  arts: 'Creative expression, culture and community heritage initiatives.'
};

export default function JaagoImpactSection() {
  const [activeView, setActiveView] = useState('impact-map');
  const [activePillar, setActivePillar] = useState('all');

  const handleTabClick = (item, index, event) => {
    event?.preventDefault();
    setActiveView(navItems[index]?.href.replace('#', '') || 'impact-map');
  };

  return (
    <section className="jaago-impact-section" aria-labelledby="jaago-impact-title">
      <div className="jaago-section-heading">
        <span className="jaago-eyebrow">JAAGO IN ACTION</span>
        <h1 id="jaago-impact-title">See where change happens.</h1>
        <p>Explore our initiatives across Bhubaneswar and beyond.</p>
      </div>

      <div className="jaago-tabs-wrap">
        <PillNav
          items={navItems}
          defaultActiveIndex={0}
          onItemClick={handleTabClick}
          itemStyle="pill"
          hoverEffect="fill"
          indicator="dot"
          layout="split"
          surface="glass"
          size="md"
          bounce={0.3}
          stretch={0.5}
          collapse="auto"
          intro
          theme="light"
          ariaLabel="Impact section navigation"
          className="jaago-impact-tabs"
        />
      </div>

      {activeView === 'impact-map' && (
        <>
          <ImpactMap activePillar={activePillar} onSelectPillar={setActivePillar} />
          <div className="jaago-bento-section">
            <div className="jaago-subheading-row">
              <div>
                <span className="jaago-eyebrow">THE SIX PILLARS</span>
                <h2>Our impact, across every community.</h2>
              </div>
              <span className="jaago-demo-caption">Interactive cards · Demo content</span>
            </div>
            <MagicBento
              columns={4}
              rowHeight={200}
              gap={12}
              radius={20}
              enableBorderGlow={true}
              enableSpotlight={true}
              spotlightRadius={300}
              clickEffect={true}
              theme="light"
            >
              {pillars.map((pillar) => (
                <MagicBentoCard
                  key={pillar.id}
                  eyebrow={pillar.label}
                  title={pillar.label === 'Rural Development' ? 'Stronger rural futures' : pillar.label === 'Community Welfare' ? 'Communities come together' : pillar.label === 'Arts & Culture' ? 'Culture keeps us connected' : pillar.label === 'Environment' ? 'A greener tomorrow' : pillar.label === 'Education' ? 'Learning opens doors' : 'Health for everyone'}
                  metric={`${initiatives.filter((item) => item.pillar === pillar.id).length} demo pin${initiatives.filter((item) => item.pillar === pillar.id).length === 1 ? '' : 's'}`}
                  description={pillarDescriptions[pillar.id]}
                  icon={pillar.icon}
                  accent={pillar.color}
                  onClick={() => {
                    setActivePillar(pillar.id);
                    window.scrollTo({ top: document.querySelector('.impact-map-frame')?.getBoundingClientRect().top + window.scrollY - 90 || 0, behavior: 'smooth' });
                  }}
                />
              ))}
            </MagicBento>
          </div>
        </>
      )}

      {activeView === 'our-growth' && (
        <section className="jaago-growth-panel">
          <div className="jaago-subheading-row">
            <div><span className="jaago-eyebrow">OUR GROWTH</span><h2>Progress worth sharing.</h2></div>
            <span className="jaago-demo-caption">Connect verified metrics to replace placeholders</span>
          </div>
          <MagicBento columns={4} rowHeight={200} gap={12} radius={20} enableBorderGlow enableSpotlight spotlightRadius={300} clickEffect theme="light">
            <MagicBentoCard eyebrow="People" title="Volunteers engaged" metric="Add data" description="Connect your volunteer records or Supabase metrics." icon="↗" accent="#2864C5" />
            <MagicBentoCard eyebrow="Action" title="Initiatives completed" metric="Add data" description="Show completed programmes using verified records." icon="✳" accent="#E77A22" />
            <MagicBentoCard eyebrow="Reach" title="People reached" metric="Add data" description="Display beneficiary totals after data validation." icon="◎" accent="#0D9DAE" />
            <MagicBentoCard eyebrow="Momentum" title="Communities served" metric="Add data" description="Connect approved geographic and programme data." icon="✿" accent="#20A66A" />
          </MagicBento>
          <div className="jaago-growth-note"><span>i</span><p>Growth numbers are intentionally left as placeholders. Add verified figures from JAAGO's records before publishing.</p></div>
        </section>
      )}

      {activeView === 'impact-overview' && (
        <section className="jaago-overview-panel">
          <div className="jaago-subheading-row">
            <div><span className="jaago-eyebrow">IMPACT OVERVIEW</span><h2>One purpose. Six ways to make a difference.</h2></div>
            <span className="jaago-demo-caption">Select a card to filter map pins</span>
          </div>
          <MagicBento columns={4} rowHeight={200} gap={12} radius={20} enableBorderGlow enableSpotlight spotlightRadius={300} clickEffect theme="light">
            {pillars.map((pillar) => (
              <MagicBentoCard
                key={pillar.id}
                eyebrow={pillar.label}
                title={pillarDescriptions[pillar.id]}
                metric="Explore initiatives"
                description="Select this card to open the related locations on the Impact Map."
                icon={pillar.icon}
                accent={pillar.color}
                onClick={() => {
                  setActivePillar(pillar.id);
                  setActiveView('impact-map');
                }}
              />
            ))}
          </MagicBento>
        </section>
      )}
    </section>
  );
}
