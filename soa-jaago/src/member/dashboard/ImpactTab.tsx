import { useMemo, useState } from 'react';
import {
  Clock, Compass, Gift, Wrench, CircleCheck, Hourglass, ShieldCheck, Lock, Award, Download, Info,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { TIERS, tierFor, POINT_RULES, LEADERBOARD_PEERS, pillarPoints } from '../memberImpact';
import type { ContributionType } from '../memberImpact';
import { PageHead, SectionHead, fmtDate, MEMBER_LABEL } from './shared';
import PillarRadar from './PillarRadar';
import PickerDrum from '../../components/ui/PickerDrum';
import type { DashCtx } from './shared';

const TYPE_ICON: Record<ContributionType, LucideIcon> = {
  mission: Compass,
  event: Compass,
  donation: Gift,
  skill: Wrench,
  campaign: ShieldCheck,
};

export default function ImpactTab({ ctx }: { ctx: DashCtx }) {
  const { stats, profile } = ctx;
  const t = tierFor(stats.lifetime);
  const TierIcon = t.current.icon;
  const [board, setBoard] = useState<'monthly' | 'overall'>('monthly');

  const rows = useMemo(() => {
    const me = { id: 'me', name: `${profile.name} (you)`, org: MEMBER_LABEL[profile.memberType], avatar: profile.avatar, lifetime: stats.lifetime, monthly: stats.monthly, me: true };
    const list = [...LEADERBOARD_PEERS.map((p) => ({ ...p, me: false })), me];
    const key = board === 'monthly' ? 'monthly' : 'lifetime';
    return list.sort((a, b) => b[key] - a[key]);
  }, [board, profile, stats.lifetime, stats.monthly]);

  return (
    <div className="mdp-impact">
      <PageHead eyebrow="My Impact" title="Your verified contribution" sub="Every number here comes from contributions a coordinator has checked — attendance scans, received donations and approved skill work." />

      <section className="mdp-impact__hero" style={{ ['--tier' as string]: t.current.color }}>
        <div className="mdp-impact__tier">
          <span className="mdp-impact__badge">
            <TierIcon size={26} />
          </span>
          <div>
            <small>Lifetime tier</small>
            <strong>{t.current.name}</strong>
            <span>{t.current.reward}</span>
          </div>
        </div>
        <div className="mdp-impact__score">
          <strong>{stats.lifetime.toLocaleString()}</strong>
          <small>Lifetime JAAGO score</small>
          <div className="mdx-meter">
            <span style={{ width: `${t.pct}%` }} />
          </div>
          <p>{t.next ? `${t.toNext} pts to ${t.next.name} — ${t.next.reward.toLowerCase()}` : 'Highest tier reached.'}</p>
        </div>
      </section>

      <div className="mdp-stats">
        {[
          { label: 'Verified hours', value: stats.hours, icon: Clock, tint: '#2563eb' },
          { label: 'Missions & events', value: stats.missions, icon: Compass, tint: '#16a34a' },
          { label: 'Donations verified', value: stats.donations, icon: Gift, tint: '#ea580c' },
          { label: 'Skill contributions', value: stats.skills, icon: Wrench, tint: '#7c3aed' },
        ].map((s) => (
          <div key={s.label} className="mdp-stat" style={{ ['--tint' as string]: s.tint }}>
            <span className="mdp-stat__icon">
              <s.icon size={18} />
            </span>
            <strong>{s.value}</strong>
            <small>{s.label}</small>
          </div>
        ))}
      </div>

      {/* Balance across JAAGO's eight pillars */}
      <section className="mdp-card">
        <SectionHead title="Your 8-pillar balance" sub="Verified points in each of JAAGO's eight pillars" />
        <PillarRadar points={pillarPoints(stats.verified)} />
      </section>

      {/* Tier reel: spin through every rank and preview its badge & reward */}
      <section className="mdp-card">
        <SectionHead title="Achievement tiers" sub="Spin the reel to preview every rank, its badge and reward · lifetime, never resets" />
        <PickerDrum
          label="Achievement tiers"
          start={t.index}
          items={TIERS.map((tier, i) => ({
            key: tier.name,
            title: tier.name,
            sub: i === 0 ? 'Where everyone starts' : `From ${tier.min.toLocaleString()} pts`,
            thumb: (
              <span className="tr-thumb" style={{ ['--tier' as string]: tier.color }}>
                <tier.icon size={20} />
              </span>
            ),
          }))}
          renderPreview={(i) => {
            const tier = TIERS[i];
            const reached = t.index >= i;
            const here = t.index === i;
            const toGo = Math.max(0, tier.min - stats.lifetime);
            return (
              <div className={`tr-card${reached ? ' is-reached' : ''}`} style={{ ['--tier' as string]: tier.color }}>
                <span className="tr-card__badge">{reached ? <tier.icon size={44} /> : <Lock size={34} />}</span>
                <small>Tier {i + 1} of {TIERS.length}</small>
                <strong>{tier.name}</strong>
                <p>{tier.reward}</p>
                <span className="tr-card__status">{here ? 'You are here' : reached ? 'Unlocked ✓' : `${toGo.toLocaleString()} pts to go`}</span>
                {!reached && (
                  <div className="mdx-meter mdx-meter--thin">
                    <span style={{ width: `${Math.min(100, (stats.lifetime / Math.max(1, tier.min)) * 100)}%` }} />
                  </div>
                )}
              </div>
            );
          }}
        />
      </section>

      <div className="mdp-grid mdp-grid--main">
        {/* Contribution timeline */}
        <section className="mdp-card">
          <SectionHead title="Contribution timeline" sub={`${stats.verified.length} verified · ${stats.pending.length} pending`} />
          <ol className="mdp-timeline">
            {stats.all.map((c) => {
              const Icon = TYPE_ICON[c.type];
              const ok = c.status === 'verified';
              return (
                <li key={c.id} className={ok ? 'is-ok' : 'is-wait'}>
                  <span className="mdp-timeline__dot">
                    <Icon size={14} />
                  </span>
                  <div>
                    <strong>{c.title}</strong>
                    <small>
                      {fmtDate(c.date)}
                      {c.hours ? ` · ${c.hours} hrs` : ''}
                      {ok && c.verifiedBy ? ` · ${c.verifiedBy}` : ''}
                    </small>
                  </div>
                  <span className={ok ? 'mdp-pts' : 'mdp-pts is-wait'}>
                    {ok ? (
                      <>
                        <CircleCheck size={13} /> +{c.points}
                      </>
                    ) : (
                      <>
                        <Hourglass size={13} /> Pending
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>

        <div className="mdp-stack">
          {/* Leaderboard: top 5 + your rank */}
          <section className="mdp-card" id="mdp-leaderboard">
            <SectionHead
              title="Leaderboard · top 5"
              action={
                <div className="mdp-seg mdp-seg--sm" role="tablist">
                  <button role="tab" aria-selected={board === 'monthly'} className={board === 'monthly' ? 'is-on' : ''} onClick={() => setBoard('monthly')}>
                    This month
                  </button>
                  <button role="tab" aria-selected={board === 'overall'} className={board === 'overall' ? 'is-on' : ''} onClick={() => setBoard('overall')}>
                    Overall
                  </button>
                </div>
              }
            />
            {(() => {
              const myRank = rows.findIndex((r) => r.me) + 1;
              const top = rows.slice(0, 5);
              const me = rows[myRank - 1];
              const val = (r: (typeof rows)[number]) => (board === 'monthly' ? r.monthly : r.lifetime);
              const row = (r: (typeof rows)[number], rank: number) => (
                <li key={r.id} className={`${r.me ? 'is-me' : ''}${rank <= 3 ? ` is-top${rank}` : ''}`}>
                  <span className="mdp-board__rank">{rank}</span>
                  <img src={r.avatar} alt="" loading="lazy" />
                  <div>
                    <strong>{r.name}</strong>
                    <small>{r.org}</small>
                  </div>
                  <b>{val(r).toLocaleString()}</b>
                </li>
              );
              const gap = myRank > 5 ? val(rows[4]) - val(me) : 0;
              return (
                <>
                  <ol className="mdp-board">{top.map((r, i) => row(r, i + 1))}</ol>
                  {myRank > 5 && (
                    <>
                      <div className="mdp-board__gap" aria-hidden="true">
                        ⋯
                      </div>
                      <ol className="mdp-board" start={myRank}>
                        {row(me, myRank)}
                      </ol>
                    </>
                  )}
                  <p className="mdp-board__you">
                    Your rank: <b>#{myRank}</b> of {rows.length}
                    {myRank > 5 ? ` · ${gap.toLocaleString()} pts to reach the top 5` : ' · you’re in the top 5!'}
                  </p>
                </>
              );
            })()}
            <p className="mdp-note">
              <Info size={13} /> Monthly ranks reset on the 1st. Your lifetime tier is never affected.
            </p>
          </section>

          {/* How points work */}
          <section className="mdp-card">
            <SectionHead title="How points are earned" sub="Only verified contributions count" />
            <ul className="mdp-rules">
              {POINT_RULES.map((r) => (
                <li key={r.type}>
                  <strong>{r.label}</strong>
                  <span>{r.rule}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {/* Rewards & recognition */}
      <section className="mdp-card">
        <SectionHead title="Rewards & recognition" sub="Certificates and medals unlock with your lifetime tier" />
        <div className="mdp-rewards">
          {TIERS.slice(1).map((tier, i) => {
            const earned = t.index >= i + 1;
            return (
              <div key={tier.name} className={`mdp-reward ${earned ? 'is-earned' : ''}`} style={{ ['--tier' as string]: tier.color }}>
                <span className="mdp-reward__medal">{earned ? <Award size={22} /> : <Lock size={18} />}</span>
                <strong>{tier.reward}</strong>
                <small>{tier.name}</small>
                {earned ? (
                  <button className="mdp-link" onClick={() => ctx.notify('Certificate requested', 'The JAAGO office will email your certificate PDF.')}>
                    <Download size={13} /> Get certificate
                  </button>
                ) : (
                  <span className="mdp-reward__lock">{Math.max(0, tier.min - stats.lifetime)} pts to go</span>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
