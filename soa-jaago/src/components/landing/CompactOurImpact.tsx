import React, { useState } from 'react';
import { Users, Trees, Clock, CheckCircle2 } from 'lucide-react';
import DecodeNumber from '../ui/DecodeNumber';
import { applyTilt, resetTilt } from '../../lib/tilt';
import { useSiteSection, useStats, statText, type SiteStats } from '../../lib/publicData';
import { NOT_UPDATED } from '../../lib/demoContent';
import './CompactOurImpact.css';

interface ImpactCardItem {
  id: string;
  number: string;
  title: string;
  subtext: string;
  tag: string;
  accent: string;
  badgeBg: string;
  badgeColor: string;
  icon: typeof Users;
}

const fmtPlus = (n: number) => (n > 0 ? `${n.toLocaleString('en-IN')}+` : '0');

/** The four headline numbers, straight from the public stats the main admin maintains (public/stats/). */
const impactCards = (st: SiteStats, empty: boolean): ImpactCardItem[] => {
  // no figures saved yet: the first card shows a sample number, the others "Not Updated"
  const fmt = (key: keyof SiteStats, sample = false) => statText(st, empty, key, { sample, fmt: fmtPlus });
  return [
  {
    // People pillar
    id: 'people',
    number: fmt('peopleReached', true),
    title: 'People Reached',
    subtext: st.villagesCovered ? `Lives touched across ${st.villagesCovered} villages & slums` : 'Lives touched by JAAGO volunteers',
    tag: 'Community',
    accent: '#2563eb',
    badgeBg: '#eff6ff',
    badgeColor: '#2563eb',
    icon: Users
  },
  {
    // Planet pillar
    id: 'trees',
    number: fmt('treesPlanted'),
    title: 'Trees Planted',
    subtext: 'Native saplings planted by volunteers',
    tag: 'Eco restore',
    accent: '#16a34a',
    badgeBg: '#f0fdf4',
    badgeColor: '#16a34a',
    icon: Trees
  },
  {
    // Community pillar — verified hours prove real ground work, not just sign-ups
    id: 'hours',
    number: fmt('volunteerHoursLogged'),
    title: 'Verified Hours',
    subtext: st.activeVolunteers ? `Ground-logged by ${st.activeVolunteers.toLocaleString('en-IN')}+ student changemakers` : 'Ground-logged by student changemakers',
    tag: 'Campus drive',
    accent: '#f59e0b',
    badgeBg: '#fffbeb',
    badgeColor: '#d97706',
    icon: Clock
  },
  {
    // Action pillar
    id: 'missions',
    number: fmt('missionsCompleted'),
    title: 'Missions Completed',
    subtext: '100% ground-verified outcomes',
    tag: 'Goal met',
    accent: '#9333ea',
    badgeBg: '#faf5ff',
    badgeColor: '#9333ea',
    icon: CheckCircle2
  }
  ];
};

/** Text the main admin saved for a card (Live impact numbers → site-content "impact-cards"); blank means "keep the built-in text". */
interface CardText {
  id: string;
  tag?: string;
  title?: string;
  subtext?: string;
}

export default function CompactOurImpact() {
  const { data: stats, empty } = useStats();
  const savedText = useSiteSection<CardText[]>('impact-cards', []);
  const IMPACT_CARDS = impactCards(stats, empty).map((card) => {
    const t = Array.isArray(savedText) ? savedText.find((x) => x.id === card.id) : undefined;
    if (!t) return card;
    return { ...card, tag: t.tag?.trim() || card.tag, title: t.title?.trim() || card.title, subtext: t.subtext?.trim() || card.subtext };
  });
  // Replays the decode effect for the hovered card
  const [replay, setReplay] = useState<Record<string, number>>({});
  const replayCard = (id: string) => setReplay((r) => ({ ...r, [id]: (r[id] || 0) + 1 }));

  // Magic Bento per-card cursor tracking & spotlight
  const handleCardPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    card.style.setProperty('--pointer-x', `${x}px`);
    card.style.setProperty('--pointer-y', `${y}px`);
    card.dataset.pointerActive = 'true';
    applyTilt(card, e.clientX, e.clientY, 10);
  };

  const handleCardPointerLeave = (e: React.PointerEvent<HTMLElement>) => {
    delete e.currentTarget.dataset.pointerActive;
    resetTilt(e.currentTarget);
  };

  // Magic Bento interactive click ripple wave
  const handleCardClick = (e: React.MouseEvent<HTMLElement>) => {
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    const wave = document.createElement('span');
    wave.className = 'impact-bento-card__wave';
    wave.style.left = `${e.clientX - rect.left}px`;
    wave.style.top = `${e.clientY - rect.top}px`;
    card.appendChild(wave);
    wave.addEventListener('animationend', () => wave.remove(), { once: true });
  };

  return (
    <section className="live-impact-section" id="live-impact" aria-labelledby="live-impact-heading">
      <div className="live-impact-container">
        {/* Header matching reference mockup */}
        <div className="live-impact-header">
          <div className="live-impact-header-left">
            <span className="live-impact-eyebrow">MADE POSSIBLE, TOGETHER</span>
            <h2 id="live-impact-heading" className="live-impact-title">
              Our live impact
            </h2>
            <p className="live-impact-subtitle">
              Real people. Meaningful action. A community making a difference.
            </p>
          </div>

          <div className="live-impact-header-right">
            <div className="live-field-pill" aria-label="Status: Live field data">
              <span className="live-field-dot" aria-hidden="true" />
              <span>Live field data</span>
            </div>
          </div>
        </div>

        {/* 4-Card Magic Bento Grid */}
        <div className="live-impact-grid">
          {IMPACT_CARDS.map((card) => {
            const IconComponent = card.icon;
            return (
              <article
                key={card.id}
                className="impact-bento-card"
                tabIndex={0}
                style={
                  {
                    '--card-accent': card.accent,
                    '--card-tint': card.badgeBg,
                    '--spotlight-color': `${card.accent}18`
                  } as React.CSSProperties
                }
                onPointerMove={handleCardPointerMove}
                onPointerLeave={handleCardPointerLeave}
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'touch') replayCard(card.id);
                }}
                onClick={handleCardClick}
              >
                {/* Top Row: Icon Badge on Left, Category Tag on Right */}
                <div className="impact-card-topline">
                  <div className="impact-icon-badge" aria-hidden="true">
                    <IconComponent size={21} strokeWidth={2.3} />
                  </div>
                  <span className="impact-category-tag">{card.tag}</span>
                </div>

                <span className="impact-card-glare" aria-hidden="true" />
                {/* Bottom: Big Stat, Label, Subtext */}
                <div className="impact-card-body">
                  {card.number === NOT_UPDATED ? (
                    <span className="impact-big-stat is-not-updated">{NOT_UPDATED}</span>
                  ) : (
                    <DecodeNumber className="impact-big-stat" value={card.number} duration={500} replayKey={replay[card.id] || 0} />
                  )}
                  <h3 className="impact-stat-title">{card.title}</h3>
                  <p className="impact-stat-subtext">{card.subtext}</p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
