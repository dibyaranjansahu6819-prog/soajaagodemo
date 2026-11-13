import { useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import PillNav from '../ui/PillNav';
import type { PillNavItem } from '../ui/PillNav';
import ImpactMap from '../ui/ImpactMap';
import MagicBento, { MagicBentoCard } from '../ui/MagicBento';
import { GraduationCap, Sprout, HeartPulse, House, HandHeart, Palette, Users, Target, Trees, Sparkles } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { pillars, initiatives } from '../../data/initiatives';
import { VOLUNTEER_GROWTH, GLOBAL_STATS } from '../../data/mockData';
import './JaagoInAction.css';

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
  const [activeView, setActiveView] = useState<'impact-map' | 'our-growth' | 'impact-overview'>('impact-map');
  const [activePillar, setActivePillar] = useState('all');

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
          collapse="auto"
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
                    metric={`${count} verified location${count === 1 ? '' : 's'}`}
                    description={pillarDescriptions[pillar.id]}
                    icon={pillarIcon(pillar.id)}
                    accent={pillar.color}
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
              metric={`${GLOBAL_STATS.activeVolunteers} active members`}
              description={`${GLOBAL_STATS.totalMembers} total registered across ITER, SUM, and partner colleges.`}
              icon={<Users size={20} strokeWidth={2.2} />}
              accent="#2864C5"
            />
            <MagicBentoCard
              eyebrow="Action"
              title="Missions accomplished"
              metric={`${GLOBAL_STATS.missionsCompleted} verified missions`}
              description="Full compliance with faculty and university social responsibility guidelines."
              icon={<Target size={20} strokeWidth={2.2} />}
              accent="#E77A22"
            />
            <MagicBentoCard
              eyebrow="Reach"
              title="People touched"
              metric={`${GLOBAL_STATS.peopleReached.toLocaleString()}+ beneficiaries`}
              description="Direct impact in health camps, school tutoring, and emergency relief."
              icon={<HandHeart size={20} strokeWidth={2.2} />}
              accent="#0D9DAE"
            />
            <MagicBentoCard
              eyebrow="Environment"
              title="Trees planted"
              metric={`${GLOBAL_STATS.treesPlanted.toLocaleString()} saplings`}
              description="Urban mini-forest restoration around Lingraj belt and Chandaka fringe."
              icon={<Trees size={20} strokeWidth={2.2} />}
              accent="#20A66A"
            />
          </MagicBento>

          <div className="jaago-growth-chart-card">
            <h4>Monthly Volunteer & Mission Growth</h4>
            <div className="jaago-chart-frame">
              <ResponsiveContainer width="100%" height={290}>
                <LineChart data={VOLUNTEER_GROWTH} margin={{ top: 15, right: 25, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} stroke="#cbd5e1" />
                  <YAxis tick={{ fontSize: 12, fill: '#64748b' }} stroke="#cbd5e1" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#e2e8f0',
                      borderRadius: 12,
                      boxShadow: '0 8px 24px rgba(0,0,0,0.08)'
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="activeVolunteers"
                    name="Active Volunteers"
                    stroke="#2563eb"
                    strokeWidth={3}
                    dot={{ r: 4, fill: '#2563eb' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="totalMembers"
                    name="Total Members"
                    stroke="#10b88a"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={{ r: 3, fill: '#10b88a' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="missions"
                    name="Completed Missions"
                    stroke="#f97316"
                    strokeWidth={2}
                    dot={{ r: 3, fill: '#f97316' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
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
                metric="Explore initiatives"
                description="Select this card to view verified project coordinates and drives on the map."
                icon={pillarIcon(pillar.id)}
                accent={pillar.color}
                onClick={() => handlePillarCardClick(pillar.id)}
              />
            ))}
          </MagicBento>
        </section>
      )}
    </section>
  );
}
