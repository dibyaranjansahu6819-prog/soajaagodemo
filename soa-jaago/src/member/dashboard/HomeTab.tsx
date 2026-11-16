import { Compass, CalendarDays, ChevronRight, Megaphone, Clock, QrCode, MapPin, Users } from 'lucide-react';
import EyesButton from '../../components/ui/EyesButton';
import { OFFICIAL_UPDATES } from '../../data/communityData';
import { tierFor, COMMITMENTS, pillarPoints } from '../memberImpact';
import PillarMandala from './PillarMandala';
import RevealText from './RevealText';
import CountUp from './CountUp';
import { completionPercent } from '../memberAuth';
import { MEMBER_LABEL, SectionHead, greeting, STATUS_LABEL } from './shared';
import type { DashCtx, OppView } from './shared';
import OpportunitiesTab from './OpportunitiesTab';

export default function HomeTab({ ctx, view, setView }: { ctx: DashCtx; view: OppView; setView: (v: OppView) => void }) {
  const { profile, stats, activities, go } = ctx;
  const first = profile.name.split(' ')[0];
  const t = tierFor(stats.lifetime);
  const TierIcon = t.current.icon;
  const complete = completionPercent(profile);

  const upcoming = activities.filter((a) => a.status === 'upcoming').slice(0, 4);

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
              <RevealText text="Welcome back," /> <span className="mdp-welcome__name">{first}</span>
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
                <QrCode size={16} /> Member card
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
              <CountUp value={stats.lifetime} />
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

      {/* "Are you ready?" — one concrete commitment people are counting on */}
      {(() => {
        const next = COMMITMENTS.find((c) => !ctx.hasActivity(c.id));
        return (
          <section className="mdp-ready">
            <div className="mdp-ready__text">
              <span className="mdp-ready__eyebrow">Are you ready?</span>
              {next ? (
                <>
                  <h2>
                    <RevealText text={next.title} key={next.id} />
                  </h2>
                  <p>
                    <Clock size={14} /> {next.when} · <MapPin size={14} /> {next.where} · <Users size={14} /> {next.spots} spots left
                  </p>
                </>
              ) : (
                <>
                  <h2>You’ve taken every open commitment.</h2>
                  <p>Thank you — people are counting on you. New slots appear here each week.</p>
                </>
              )}
            </div>
            <EyesButton
              onClick={() => {
                if (!next) return ctx.go('opportunities', 'mine');
                ctx.addActivity({ refId: next.id, kind: 'commitment', title: next.title, when: `${next.when} · ${next.where}`, status: 'upcoming' });
                ctx.notify('You’re in!', `${next.title} — it’s now in your upcoming commitments.`);
              }}
            >
              {next ? 'Yes, I’m in' : 'See my commitments'}
            </EyesButton>
          </section>
        );
      })()}

      {/* Impact mandala — the eight pillars as a blooming lotus */}
      <section className="mdp-card pm-wrap">
        <SectionHead title="Your impact mandala" sub="Hover a petal to see that pillar and the next drive you can join" />
        <PillarMandala points={pillarPoints(stats.verified)} verified={stats.verified} onGo={(to) => (to === 'learn' ? go('learn') : go('opportunities', 'volunteer'))} />
      </section>

      {/* Opportunities live on Home — no separate tab */}
      <OpportunitiesTab ctx={ctx} view={view} setView={setView} embedded />

      <div className="mdp-grid mdp-grid--half mdp-home__side">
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

      </div>
    </div>
  );
}
