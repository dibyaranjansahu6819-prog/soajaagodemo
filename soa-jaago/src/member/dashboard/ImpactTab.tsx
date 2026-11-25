import {
  Clock, Compass, Gift, Wrench, CircleCheck, Hourglass, ShieldCheck, Lock, Award, Download, QrCode, CalendarDays,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { TIERS, badgeFor, entrySemester, eventGoal, BADGE_MONTHS } from '../memberImpact';
import type { ContributionType } from '../memberImpact';
import { PageHead, SectionHead, fmtDate } from './shared';
import CountUp from './CountUp';
import PickerDrum from '../../components/ui/PickerDrum';
import type { DashCtx } from './shared';
import { requestCertificate } from '../certificates';

const TYPE_ICON: Record<ContributionType, LucideIcon> = {
  mission: Compass,
  event: Compass,
  donation: Gift,
  skill: Wrench,
  campaign: ShieldCheck,
};

/** Certificate frame colours, badge 2 → 8 (green, gold, blue, purple, silver, red, teal). */
const CERT_FRAME = ['#2f7d32', '#c99a06', '#2f6fd6', '#9b4fc9', '#8f9aa8', '#d43f3a', '#11867c'];

/** How a contribution becomes "verified" — there are no points, only checked records. */
const VERIFY_RULES: { label: string; rule: string }[] = [
  { label: 'Missions & events', rule: 'The organiser scans your profile QR on site — it shows on your profile in a few minutes' },
  { label: 'Donations', rule: 'Verified once the donation desk receives and checks the items' },
  { label: 'Skill work', rule: 'Verified when the coordinator approves what you delivered' },
  { label: 'Semester badges', rule: `One every ${BADGE_MONTHS} months from the semester you entered — 8 across 4 years` },
];

export default function ImpactTab({ ctx }: { ctx: DashCtx }) {
  const { stats, profile } = ctx;
  const t = badgeFor(profile);
  const g = eventGoal(t.semester, stats.missions);
  const TierIcon = t.current.icon;

  return (
    <div className="mdp-impact">
      <PageHead eyebrow="My Impact" title="Your verified contribution" sub="Every number here comes from contributions a coordinator has checked — attendance scans, received donations and approved skill work." />

      <section className="mdp-impact__hero" style={{ ['--tier' as string]: t.current.color }}>
        <div className="mdp-impact__tier">
          <span className="mdp-impact__badge">
            <TierIcon size={26} />
          </span>
          <div>
            <small>Semester {t.semester} badge</small>
            <strong>{t.current.name}</strong>
            <span>{t.current.reward}</span>
          </div>
        </div>
        <div className="mdp-impact__score">
          <strong>
            <CountUp value={stats.missions} />
          </strong>
          <small>
            Events attended · {g.pct}% of the semester {t.semester} goal ({g.goal})
          </small>
          <div className="mdx-meter" aria-label={`Semester ${t.semester} event goal ${g.pct}%`}>
            <span style={{ width: `${g.pct}%` }} />
          </div>
          <p>{t.next ? `${t.monthsToNext} ${t.monthsToNext === 1 ? 'month' : 'months'} to ${t.next.name} (semester ${t.next.min}) — ${t.next.reward.toLowerCase()}` : 'All 8 semester badges earned.'}</p>
        </div>
      </section>

      <div className="mdp-figures">
        {[
          { label: 'Verified hours', value: stats.hours, icon: Clock, tint: '#2563eb' },
          { label: 'Missions & events', value: stats.missions, icon: Compass, tint: '#16a34a' },
          { label: 'Donations verified', value: stats.donations, icon: Gift, tint: '#ea580c' },
          { label: 'Skill contributions', value: stats.skills, icon: Wrench, tint: '#7c3aed' },
        ].map((s) => (
          <div key={s.label} className="mdp-figure" style={{ ['--tint' as string]: s.tint }}>
            <strong>
              <CountUp value={s.value} />
            </strong>
            <small>
              <s.icon size={14} /> {s.label}
            </small>
          </div>
        ))}
      </div>

      {/* Badge reel: spin through all 8 semester badges */}
      <section className="mdp-card">
        <SectionHead title="Semester badges" sub={`One badge every ${BADGE_MONTHS} months · 8 across 4 years · you started at semester ${entrySemester(profile)}`} />
        <PickerDrum
          label="Semester badges"
          start={t.index}
          items={TIERS.map((tier) => ({
            key: tier.name,
            title: tier.name,
            sub: `Semester ${tier.min}`,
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
            const monthsAway = here || reached ? 0 : t.monthsToNext + (i - t.index - 1) * BADGE_MONTHS;
            return (
              <div className={`tr-card${reached ? ' is-reached' : ''}`} style={{ ['--tier' as string]: tier.color }}>
                <span className="tr-card__badge">{reached ? <tier.icon size={44} /> : <Lock size={34} />}</span>
                <small>
                  Badge {i + 1} of {TIERS.length} · semester {tier.min}
                </small>
                <strong>{tier.name}</strong>
                <p>{tier.reward}</p>
                <span className="tr-card__status">{here ? 'You are here' : reached ? 'Earned ✓' : `In about ${monthsAway} months`}</span>
                {!reached && (
                  <div className="mdx-meter mdx-meter--thin">
                    <span style={{ width: `${Math.min(100, ((t.index + t.pct / 100) / i) * 100)}%` }} />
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
                        <CircleCheck size={13} /> Verified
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
          <section className="mdp-card">
            <SectionHead title="How verification works" sub="Only checked records count — no points, no score" />
            <ul className="mdp-rules">
              {VERIFY_RULES.map((r) => (
                <li key={r.label}>
                  <strong>{r.label}</strong>
                  <span>{r.rule}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="mdp-card">
            <SectionHead title="Your attendance QR" sub="The quickest way to get an activity verified" />
            <ul className="mdp-rules">
              <li>
                <strong>
                  <QrCode size={14} /> At the venue
                </strong>
                <span>Open Profile → Member card and show the QR to the main organiser before you leave.</span>
              </li>
              <li>
                <strong>
                  <CalendarDays size={14} /> Same day
                </strong>
                <span>The activity appears in your timeline, marked verified, within a few minutes.</span>
              </li>
            </ul>
          </section>
        </div>
      </div>

      {/* Rewards & recognition */}
      <section className="mdp-card">
        <SectionHead title="Rewards & recognition" sub="Certificates and medals come with your semester badges" />
        <div className="mdp-rewards">
          {TIERS.slice(1).map((tier, i) => {
            const earned = t.index >= i + 1;
            return (
              <div key={tier.name} className={`mdp-reward mdp-cert-frame ${earned ? 'is-earned' : ''}`} style={{ ['--tier' as string]: CERT_FRAME[i] ?? tier.color }}>
                <span className="mdp-reward__medal">{earned ? <Award size={22} /> : <Lock size={18} />}</span>
                <strong>{tier.reward}</strong>
                <small>{earned ? 'Earned by you' : tier.name}</small>
                {earned ? (
                  <button className="mdp-link" onClick={() => void requestCertificate(ctx, tier.min)}>
                    <Download size={14} /> Get certificate
                  </button>
                ) : (
                  <span className="mdp-reward__lock">Semester {tier.min}</span>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
