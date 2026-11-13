import {
  Compass, Gift, Wrench, CalendarDays, ChevronRight, MapPin, Megaphone, ShieldCheck, Clock, Award,
  CircleCheck, Hourglass, QrCode,
} from 'lucide-react';
import { MISSIONS } from '../../data/mockData';
import { OFFICIAL_UPDATES } from '../../data/communityData';
import { TIERS, tierFor } from '../memberImpact';
import { completionPercent } from '../memberAuth';
import { MEMBER_LABEL, SectionHead, fmtDate, greeting, STATUS_LABEL } from './shared';
import type { DashCtx } from './shared';

const QUICK = [
  { label: 'Find Opportunities', sub: 'Missions & events near you', icon: Compass, tint: '#2563eb', tab: 'opportunities', sub2: 'volunteer' },
  { label: 'Donate Items', sub: 'Books, clothes, stationery…', icon: Gift, tint: '#ea580c', tab: 'opportunities', sub2: 'donate' },
  { label: 'Offer Skills', sub: 'Code, design, teach, write', icon: Wrench, tint: '#7c3aed', tab: 'opportunities', sub2: 'skills' },
  { label: 'Upcoming Events', sub: 'Your registrations', icon: CalendarDays, tint: '#16a34a', tab: 'opportunities', sub2: 'mine' },
] as const;

export default function HomeTab({ ctx }: { ctx: DashCtx }) {
  const { profile, stats, activities, go } = ctx;
  const first = profile.name.split(' ')[0];
  const t = tierFor(stats.lifetime);
  const TierIcon = t.current.icon;
  const complete = completionPercent(profile);

  const interests = (profile.interests ?? []).join(' ').toLowerCase();
  const recommended = [...MISSIONS]
    .sort((a, b) => Number(interests.includes(b.pillar.toLowerCase().split(' ')[0])) - Number(interests.includes(a.pillar.toLowerCase().split(' ')[0])))
    .slice(0, 3);
  const upcoming = activities.filter((a) => a.status === 'upcoming').slice(0, 4);
  const earned = TIERS.slice(1, t.index + 1).reverse();
  const firstDonation = stats.verified.find((c) => c.type === 'donation');
  const firstSkill = stats.verified.find((c) => c.type === 'skill');

  return (
    <div className="mdp-home">
      {/* Personalised welcome banner — header.png cover */}
      <section className="mdp-welcome">
        <div className="mdp-welcome__cover" aria-hidden="true">
          <img src="/images/header.png" alt="" />
        </div>
        <div className="mdp-welcome__body">
          <div className="mdp-welcome__text">
            <span className="mdp-welcome__eyebrow">{greeting()}</span>
            <h1>
              Welcome back, <span>{first}</span>
            </h1>
            <p>
              {MEMBER_LABEL[profile.memberType]} · {profile.jaagoId}
              {profile.college ? ` · ${profile.college}` : profile.area ? ` · ${profile.area}` : ''}
            </p>
            <div className="mdp-welcome__actions">
              <button className="mdx-btn" onClick={() => go('opportunities', 'volunteer')}>
                <Compass size={16} /> Find an opportunity
              </button>
              <button className="mdp-btn-soft" onClick={() => go('profile')}>
                <QrCode size={16} /> Membership card
              </button>
            </div>
          </div>

          <div className="mdp-scorecard" style={{ ['--tier' as string]: t.current.color }}>
            <div className="mdp-scorecard__top">
              <span className="mdp-scorecard__badge">
                <TierIcon size={18} />
              </span>
              <div>
                <small>Current tier</small>
                <strong>{t.current.name}</strong>
              </div>
            </div>
            <div className="mdp-scorecard__num">
              {stats.lifetime.toLocaleString()}
              <small>Lifetime JAAGO score · verified</small>
            </div>
            <div className="mdx-meter" aria-label={`Progress to next tier ${t.pct}%`}>
              <span style={{ width: `${t.pct}%` }} />
            </div>
            <p className="mdp-scorecard__next">
              {t.next ? (
                <>
                  <b>{t.toNext}</b> pts to <b>{t.next.name}</b>
                </>
              ) : (
                'Highest tier reached — thank you, Champion.'
              )}
            </p>
            <button className="mdp-link" onClick={() => go('impact')}>
              View my impact <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </section>

      {/* Quick actions */}
      <section className="mdp-quick">
        {QUICK.map((q) => (
          <button key={q.label} className="mdp-quick__item" style={{ ['--tint' as string]: q.tint }} onClick={() => go(q.tab, q.sub2)}>
            <span className="mdp-quick__icon">
              <q.icon size={20} />
            </span>
            <span className="mdp-quick__text">
              <strong>{q.label}</strong>
              <small>{q.sub}</small>
            </span>
            <ChevronRight size={16} className="mdp-quick__arrow" />
          </button>
        ))}
      </section>

      {complete < 100 && (
        <button className="mdx-nudge" onClick={() => go('profile')}>
          <div className="mdx-nudge__ring" style={{ ['--p' as string]: complete }}>
            <span>{complete}%</span>
          </div>
          <div className="mdx-nudge__text">
            <strong>Complete your profile</strong>
            <span>Add your skills and causes so we can recommend the right opportunities.</span>
          </div>
          <ChevronRight size={18} />
        </button>
      )}

      <div className="mdp-grid mdp-grid--main">
        <section className="mdp-card">
          <SectionHead
            title="Recommended for you"
            sub="Based on the causes you follow"
            action={
              <button className="mdp-link" onClick={() => go('opportunities', 'volunteer')}>
                All opportunities <ChevronRight size={14} />
              </button>
            }
          />
          <div className="mdp-reco">
            {recommended.map((m) => {
              const fill = Math.min(100, Math.round((m.volunteers.current / m.volunteers.total) * 100));
              return (
                <button key={m.id} className="mdp-reco__item" onClick={() => go('opportunities', 'volunteer')}>
                  <img src={m.image} alt="" loading="lazy" />
                  <div>
                    <span className="mdx-pill">{m.pillar}</span>
                    <strong>{m.title}</strong>
                    <small>
                      <MapPin size={12} /> {m.location}
                    </small>
                    <div className="mdx-meter mdx-meter--thin">
                      <span style={{ width: `${fill}%` }} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="mdp-card">
          <SectionHead title="Upcoming commitments" sub="What you've signed up for" />
          {upcoming.length === 0 ? (
            <div className="mdp-empty">
              <CalendarDays size={22} />
              <p>No commitments yet. Register for a mission or take up a community commitment.</p>
              <button className="mdp-link" onClick={() => go('opportunities', 'volunteer')}>
                Browse opportunities <ChevronRight size={14} />
              </button>
            </div>
          ) : (
            <ul className="mdp-list">
              {upcoming.map((a) => (
                <li key={a.id}>
                  <span className="mdp-list__icon">
                    <CalendarDays size={16} />
                  </span>
                  <div>
                    <strong>{a.title}</strong>
                    <small>{a.when}</small>
                  </div>
                  <span className="mdp-status is-upcoming">{STATUS_LABEL[a.status]}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mdp-grid mdp-grid--three">
        <section className="mdp-card">
          <SectionHead
            title="Recent contributions"
            action={
              <button className="mdp-link" onClick={() => go('impact')}>
                Timeline <ChevronRight size={14} />
              </button>
            }
          />
          <ul className="mdp-list">
            {stats.all.slice(0, 4).map((c) => (
              <li key={c.id}>
                <span className={`mdp-list__icon ${c.status === 'verified' ? 'is-ok' : 'is-wait'}`}>
                  {c.status === 'verified' ? <CircleCheck size={16} /> : <Hourglass size={16} />}
                </span>
                <div>
                  <strong>{c.title}</strong>
                  <small>
                    {fmtDate(c.date)}
                    {c.hours ? ` · ${c.hours} hrs` : ''}
                  </small>
                </div>
                <b className={c.status === 'verified' ? 'mdp-pts' : 'mdp-pts is-wait'}>
                  {c.status === 'verified' ? `+${c.points}` : 'Pending'}
                </b>
              </li>
            ))}
          </ul>
        </section>

        <section className="mdp-card">
          <SectionHead title="Announcements" />
          <ul className="mdp-news">
            {OFFICIAL_UPDATES.map((u) => (
              <li key={u.id}>
                <Megaphone size={15} />
                <div>
                  <strong>{u.title}</strong>
                  <p>{u.body}</p>
                  <small>
                    <Clock size={11} /> {u.date}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="mdp-card">
          <SectionHead title="Achievements" sub="Earned through verified work" />
          <ul className="mdp-achieve">
            {earned.map((tier) => (
              <li key={tier.name} style={{ ['--tier' as string]: tier.color }}>
                <span>
                  <tier.icon size={16} />
                </span>
                <div>
                  <strong>{tier.name}</strong>
                  <small>{tier.reward}</small>
                </div>
              </li>
            ))}
            {firstDonation && (
              <li style={{ ['--tier' as string]: '#ea580c' }}>
                <span>
                  <Gift size={16} />
                </span>
                <div>
                  <strong>First donation verified</strong>
                  <small>{firstDonation.title}</small>
                </div>
              </li>
            )}
            {firstSkill && (
              <li style={{ ['--tier' as string]: '#7c3aed' }}>
                <span>
                  <Award size={16} />
                </span>
                <div>
                  <strong>Skill contributor</strong>
                  <small>{firstSkill.title}</small>
                </div>
              </li>
            )}
            {earned.length === 0 && !firstDonation && !firstSkill && (
              <li className="mdp-achieve__empty">
                <ShieldCheck size={16} /> Your first verified contribution unlocks Active Contributor progress.
              </li>
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
