import { useState } from 'react';
import { useTheme } from '../../lib/theme';
import PillNav from '../ui/PillNav';
import type { PillNavItem } from '../ui/PillNav';
import { lazyClient } from '../../lib/clientOnly';
import MagicBento, { MagicBentoCard } from '../ui/MagicBento';
import { GraduationCap, Sprout, HeartPulse, House, HandHeart, Palette, Users, Target, Trees, Sparkles } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { usePillars, useInitiatives, useGrowth, useStats, statText, type SiteStats } from '../../lib/publicData';
import { isDemo, NOT_UPDATED } from '../../lib/demoContent';
import GrowthChart from './GrowthChart';
import './JaagoInAction.css';

// Leaflet needs a browser and is ~150 kB: load the map only in the browser, once it nears the viewport.
// The placeholder keeps the map's height so nothing jumps when it arrives.
const ImpactMap = lazyClient(() => import('../ui/ImpactMap'), {
  whenVisible: true,
  placeholderClassName: 'impact-map-placeholder',
  loader: true,
});

const navItems: PillNavItem[] = [
  { label: 'Impact Map', href: '#impact-map' },
  { label: 'Our Growth', href: '#our-growth' },
  { label: 'Impact Overview', href: '#impact-overview' }
];

const pillarDescriptions: Record<string, string> = {
  education: 'Learning opportunities, school tutoring, and education-led student community drives.',
  environment: 'Community action for urban forestry, plantation drives, and cleaner campuses.',
  health: 'Health awareness, rural wellness checkups, and 24/7 volunteer emergency blood mobilization.',
  rural: 'Partnerships and skill programmes that directly uplift rural self-help groups.',
  community: 'Local elder care, social inclusion, and volunteer-led community welfare.',
  arts: 'Creative expression, traditional heritage arts, and civic awareness poster campaigns.'
};

// Professional line icons instead of emoji / glyphs
const PILLAR_ICONS: Record<string, LucideIcon> = {
  education: GraduationCap,
  environment: Sprout,
  health: HeartPulse,
  rural: House,
  community: HandHeart,
  arts: Palette
};

const pillarIcon = (id: string) => {
  const Icon = PILLAR_ICONS[id] ?? Sparkles;
  return <Icon size={20} strokeWidth={2.2} />;
};

export default function JaagoInAction() {
  const { data: pillars } = usePillars();
  const { data: initiatives } = useInitiatives();
  const { data: VOLUNTEER_GROWTH } = useGrowth();
  const { data: GLOBAL_STATS, empty: noStats } = useStats();
  const stat = (key: keyof SiteStats, sample = false) => statText(GLOBAL_STATS, noStats, key, { sample });
  const { resolvedTheme } = useTheme();
  const [activeView, setActiveView] = useState<'impact-map' | 'our-growth' | 'impact-overview'>('impact-map');
  const [activePillar, setActivePillar] = useState('all');
  // Backend still empty: the map holds one sample location. Its pillar card shows the sample; the other five
  // pillar cards read "Not Updated" until real initiatives are published.
  const demoMode = initiatives.length > 0 && initiatives.every((i) => isDemo(i));
  const pillarEmpty = (id: string) => demoMode && !initiatives.some((i) => i.pillar === id);

  const handleTabClick = (_item: PillNavItem, index: number, event?: React.MouseEvent) => {
    event?.preventDefault();
    const views: Array<'impact-map' | 'our-growth' | 'impact-overview'> = ['impact-map', 'our-growth', 'impact-overview'];
    setActiveView(views[index] || 'impact-map');
  };

  const handlePillarCardClick = (pillarId: string) => {
    setActivePillar(pillarId);
    setActiveView('impact-map');
    const el = document.querySelector('.impact-map-frame');
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY - 90;
      window.scrollTo({ top, behavior: 'smooth' });
    }
  };

  return (
    <section className="jaago-impact-section" id="impact-map" aria-labelledby="jaago-impact-title">
      <div className="jaago-section-heading">
        <span className="jaago-eyebrow">JAAGO IN ACTION</span>
        <h2 id="jaago-impact-title">See where change happens.</h2>
        <p>Explore our initiatives across Bhubaneswar and beyond.</p>
      </div>

      <div className="jaago-tabs-wrap">
        <PillNav
          items={navItems}
          activeHref={`#${activeView}`}
          onItemClick={handleTabClick}
          itemStyle="pill"
          hoverEffect="fill"
          indicator="dot"
          layout="split"
          surface="glass"
          size="md"
          collapse="never"
          theme={resolvedTheme === 'dark' ? 'jaago-night' : 'light'}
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
                <h3>Our impact, across every community.</h3>
              </div>
              <span className="jaago-demo-caption">Interactive cards · Click to filter map</span>
            </div>

            <MagicBento
              columns={3}
              rowHeight={195}
              gap={14}
              radius={22}
              enableBorderGlow={true}
              enableSpotlight={true}
              spotlightRadius={300}
              clickEffect={true}
              theme="light"
            >
              {pillars.map((pillar) => {
                const count = initiatives.filter((item) => item.pillar === pillar.id).length;
                return (
                  <MagicBentoCard
                    key={pillar.id}
                    eyebrow={pillar.label}
                    title={
                      pillar.label === 'Rural Development'
                        ? 'Stronger rural futures'
                        : pillar.label === 'Community Welfare'
                        ? 'Communities come together'
                        : pillar.label === 'Arts & Culture'
                        ? 'Culture keeps us connected'
                        : pillar.label === 'Environment'
                        ? 'A greener tomorrow'
                        : pillar.label === 'Education'
                        ? 'Learning opens doors'
                        : 'Health for everyone'
                    }
                    metric={pillarEmpty(pillar.id) ? NOT_UPDATED : `${count} ${demoMode ? 'sample' : 'verified'} location${count === 1 ? '' : 's'}`}
                    description={pillarEmpty(pillar.id) ? 'Locations for this pillar appear here once the JAAGO team publishes them.' : pillarDescriptions[pillar.id]}
                    icon={pillarIcon(pillar.id)}
                    accent={pillar.color}
                    className={pillarEmpty(pillar.id) ? 'is-not-updated' : ''}
                    onClick={() => handlePillarCardClick(pillar.id)}
                  />
                );
              })}
            </MagicBento>
          </div>
        </>
      )}

      {activeView === 'our-growth' && (
        <section className="jaago-growth-panel">
          <div className="jaago-subheading-row">
            <div>
              <span className="jaago-eyebrow">OUR GROWTH</span>
              <h3>Progress worth sharing.</h3>
            </div>
            <span className="jaago-demo-caption">Verified data from SOA JAAGO records</span>
          </div>

          <MagicBento
            columns={4}
            rowHeight={190}
            gap={14}
            radius={20}
            enableBorderGlow={true}
            enableSpotlight={true}
            spotlightRadius={300}
            clickEffect={true}
            theme="light"
          >
            <MagicBentoCard
              eyebrow="Volunteers"
              title="Active student network"
              metric={noStats ? `${stat('activeVolunteers', true)} active members (sample)` : `${GLOBAL_STATS.activeVolunteers} active members`}
              description={`${stat('totalMembers', true)} total registered across ITER, SUM, and partner colleges.`}
              icon={<Users size={20} strokeWidth={2.2} />}
              accent="#2864C5"
            />
            <MagicBentoCard
              eyebrow="Action"
              title="Missions accomplished"
              metric={noStats ? stat('missionsCompleted') : `${GLOBAL_STATS.missionsCompleted} verified missions`}
              description="Full compliance with faculty and university social responsibility guidelines."
              icon={<Target size={20} strokeWidth={2.2} />}
              accent="#E77A22"
            />
            <MagicBentoCard
              eyebrow="Reach"
              title="People touched"
              metric={noStats ? stat('peopleReached') : `${GLOBAL_STATS.peopleReached.toLocaleString()}+ beneficiaries`}
              description="Direct impact in health camps, school tutoring, and emergency relief."
              icon={<HandHeart size={20} strokeWidth={2.2} />}
              accent="#0D9DAE"
            />
            <MagicBentoCard
              eyebrow="Environment"
              title="Trees planted"
              metric={noStats ? stat('treesPlanted') : `${GLOBAL_STATS.treesPlanted.toLocaleString()} saplings`}
              description="Urban mini-forest restoration around Lingraj belt and Chandaka fringe."
              icon={<Trees size={20} strokeWidth={2.2} />}
              accent="#20A66A"
            />
          </MagicBento>

          <div className="jaago-growth-chart-card">
            <h4>Monthly Volunteer & Mission Growth</h4>
            {VOLUNTEER_GROWTH.length > 1 ? <GrowthChart data={VOLUNTEER_GROWTH} /> : <p className="jaago-demo-caption">Growth data will appear here once the first monthly snapshot is recorded.</p>}
          </div>
        </section>
      )}

      {activeView === 'impact-overview' && (
        <section className="jaago-overview-panel">
          <div className="jaago-subheading-row">
            <div>
              <span className="jaago-eyebrow">IMPACT OVERVIEW</span>
              <h3>One purpose. Six ways to make a difference.</h3>
            </div>
            <span className="jaago-demo-caption">Select any card to navigate to initiatives</span>
          </div>

          <MagicBento
            columns={3}
            rowHeight={210}
            gap={14}
            radius={22}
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
                title={pillarDescriptions[pillar.id]}
                metric={pillarEmpty(pillar.id) ? NOT_UPDATED : 'Explore initiatives'}
                description={
                  pillarEmpty(pillar.id)
                    ? 'Initiatives for this pillar appear here once the JAAGO team publishes them.'
                    : 'Select this card to view verified project coordinates and drives on the map.'
                }
                icon={pillarIcon(pillar.id)}
                accent={pillar.color}
                className={pillarEmpty(pillar.id) ? 'is-not-updated' : ''}
                onClick={() => handlePillarCardClick(pillar.id)}
              />
            ))}
          </MagicBento>
        </section>
      )}
    </section>
  );
}
