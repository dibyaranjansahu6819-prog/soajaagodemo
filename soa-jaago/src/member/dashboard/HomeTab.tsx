import { useState } from 'react';
import { Compass, ChevronRight, Clock, QrCode, MapPin, Users, Sun, X } from 'lucide-react';
import EyesButton from '../../components/ui/EyesButton';
import { badgeFor, eventGoal } from '../memberImpact';
import PillarMandala from './PillarMandala';
import MagicBento from '../../components/ui/MagicBento';
import RevealText from './RevealText';
import CountUp from './CountUp';
import { SnapNumber } from '../../lib/snap';
import { completionPercent } from '../memberAuth';
import { MEMBER_LABEL, SectionHead, greeting, useStored } from './shared';
import { FieldPass, LiveWire } from './HomeField';
import type { DashCtx, OppView } from './shared';
import OpportunitiesTab from './OpportunitiesTab';
import { useEvents } from '../../lib/publicData';
import { useEventRegister } from './useEventRegister';

export default function HomeTab({ ctx, view, setView }: { ctx: DashCtx; view: OppView; setView: (v: OppView) => void }) {
  const { profile, stats, activities, go } = ctx;
  const first = profile.name.split(' ')[0];
  const t = badgeFor(profile);
  const g = eventGoal(t.semester, stats.missions);
  const TierIcon = t.current.icon;
  const complete = completionPercent(profile);
  // the profile reminder can be dismissed; it comes back after 14 days if the profile is still incomplete
  const [nudgeHiddenAt, setNudgeHiddenAt] = useStored<number>('jaago_nudge_hidden_at', 0);
  const [openedAt] = useState(() => Date.now());
  const nudgeHidden = openedAt - nudgeHiddenAt < 14 * 864e5 || (nudgeHiddenAt > openedAt);

  const upcoming = activities.filter((a) => a.status === 'upcoming').slice(0, 4);
  const { data: allEvents } = useEvents();
  const readyEvents = allEvents.filter((e) => e.status !== 'COMPLETED');
  const { register, modal } = useEventRegister(ctx.hub);

  return (
    <div className="mdp-home">
      {modal}
      {/* Personalised welcome banner — header.png cover */}
      <section className="mdp-welcome" data-tilt-max="2.5">
        <div className="mdp-welcome__cover" aria-hidden="true">
          <img src="/images/header.png" alt="" />
        </div>
        <span className="mdp-welcome__orb is-a" aria-hidden="true" />
        <span className="mdp-welcome__orb is-b" aria-hidden="true" />
        <div className="mdp-welcome__body">
          <div className="mdp-welcome__text">
            <span className="mdp-welcome__eyebrow">
              <Sun size={14} /> {greeting()}
            </span>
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
              <span className="tier-medal" aria-hidden="true">
                <span className="tier-medal__orbit" />
                <span className="tier-medal__coin">
                  <TierIcon size={20} />
                </span>
              </span>
              <div>
                <small>Semester {t.semester} badge</small>
                <strong>{t.current.name}</strong>
              </div>
            </div>
            <div className="mdp-scorecard__num">
              <CountUp value={stats.missions} />
              <small>Events attended · QR-verified</small>
            </div>
            <div className="mdp-scorecard__goal">
              <span>
                {stats.missions} of {g.goal} events for semester {t.semester}
              </span>
              <b><SnapNumber value={g.pct} />%</b>
            </div>
            <div className="mdx-meter mdp-scorecard__meter" aria-label={`Semester ${t.semester} event goal ${g.pct}%`}>
              <span style={{ width: `${g.pct}%` }} />
            </div>
            <p className="mdp-scorecard__next">
              {t.next ? (
                <>
                  <b>{t.monthsToNext}</b> {t.monthsToNext === 1 ? 'month' : 'months'} to <b>{t.next.name}</b>
                </>
              ) : (
                'All 8 badges earned — thank you, Legend.'
              )}
            </p>
            <button className="mdp-link" onClick={() => go('impact')}>
              View my impact <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </section>

      {complete < 100 && !nudgeHidden && (
        <div
          className="mdx-nudge"
          role="link"
          tabIndex={0}
          onClick={() => go('profile')}
          onKeyDown={(e) => {
            if (e.key === 'Enter') go('profile');
          }}
        >
          <div className="mdx-nudge__ring" style={{ ['--p' as string]: complete }}>
            <span>{complete}%</span>
          </div>
          <div className="mdx-nudge__text">
            <strong>Complete your profile</strong>
            <span>Add your skills and causes so we can recommend the right opportunities.</span>
          </div>
          <button
            type="button"
            className="mdx-nudge__x"
            aria-label="Hide this reminder"
            onClick={(e) => {
              e.stopPropagation();
              setNudgeHiddenAt(Date.now());
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* "Are you ready?" — the next open event people are counting on */}
      {(() => {
        const next = readyEvents.find((e) => !ctx.hasActivity(`event:${e.id}`));
        const left = next?.volunteers ? Math.max(0, next.volunteers.total - next.volunteers.current) : null;
        return (
          <section className="mdp-ready">
            <span className="mdp-ready__sun" aria-hidden="true" />
            <span className="mdp-ready__sun" aria-hidden="true" />
            <div className="mdp-ready__text">
              <span className="mdp-ready__eyebrow">Are you ready?</span>
              {next ? (
                <>
                  <h2>
                    <RevealText text={next.title} key={next.id} />
                  </h2>
                  <div className="mdp-ready__chips">
                    <span>
                      <Clock size={14} /> {next.date}{next.startTime ? ` · ${next.startTime}` : ''}
                    </span>
                    <span>
                      <MapPin size={14} /> {next.venue}
                    </span>
                    {left !== null && (
                      <span className="is-hot">
                        <Users size={14} /> {left ? `${left} spots left` : 'Full — waitlist open'}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <h2>You’re on every open event.</h2>
                  <p>Thank you — people are counting on you. New events appear here as they are announced.</p>
                </>
              )}
            </div>
            <EyesButton
              onClick={() => {
                if (!next) return ctx.go('opportunities', 'mine');
                register(next, (status) => {
                  if (status) ctx.notify(status === 'WAITLISTED' ? 'You’re on the waitlist' : 'You’re in!', `${next.title} — it’s now in your upcoming commitments.`);
                });
              }}
            >
              {next ? 'Yes, I’m in' : 'See my commitments'}
            </EyesButton>
          </section>
        );
      })()}

      {/* Impact mandala — the eight pillars as a blooming lotus */}
      <div className="pm-block">
        <SectionHead title="Your impact mandala" sub="Hover a petal to see that pillar and the next drive you can join" />
        <MagicBento columns={1} rowHeight={0} gap={0} radius={24} spotlightRadius={460} tiltDeg={3} className="pm-bento">
          <section className="mdp-card pm-wrap magic-bento-card" style={{ ['--card-accent' as string]: '#fdba74' }}>
            <span className="magic-bento-card__glare" aria-hidden="true" />
            <span className="pm-emoji" role="img" aria-label="Impact">
              🌍
            </span>
            <PillarMandala points={stats.pillarCounts} verified={stats.verified} onGo={(to) => (to === 'learn' ? go('learn') : go('opportunities', 'volunteer'))} />
          </section>
        </MagicBento>
      </div>

      {/* Opportunities live on Home — no separate tab */}
      <OpportunitiesTab ctx={ctx} view={view} setView={setView} embedded />

      <div className="mdp-grid mdp-grid--half mdp-home__side">
        <FieldPass profile={profile} upcoming={upcoming} onBrowse={() => go('opportunities', 'volunteer')} />
        <LiveWire />
      </div>
    </div>
  );
}
