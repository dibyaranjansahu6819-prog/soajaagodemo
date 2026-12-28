import RandomLetterSwap from '../../components/ui/RandomLetterSwap';
import { useState } from 'react';
import SquadDispatch from './SquadDispatch';
import FieldBoard from './FieldBoard';
import { FIELD_ROLES } from '../fieldData';
import { useEventDispatch } from '../fieldHooks';
import { useEvents, useMissions } from '../../lib/publicData';
import type { FieldRole } from '../fieldData';
import {
  CalendarDays, CircleCheck, HandHeart, Gift, Wrench, Megaphone, ListChecks, Clock,
  BookOpen, Shirt, PenTool, Puzzle, Leaf, Package, Laptop, Palette, Camera, GraduationCap, FileText, Award,
  Download, Lock,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { DONATION_CATEGORIES, DROP_POINTS, SKILLS, TIERS, badgeFor } from '../memberImpact';
import type { DonationKey, ActivityStatus } from '../memberImpact';
import { PageHead, SectionHead, STATUS_LABEL, fmtDate } from './shared';
import type { DashCtx, OppView } from './shared';
import { requestCertificate } from '../certificates';
import { useEventRegister } from './useEventRegister';

const VIEWS: { key: OppView; label: string; icon: LucideIcon }[] = [
  { key: 'volunteer', label: 'Volunteer & Events', icon: HandHeart },
  { key: 'donate', label: 'Donate & Share', icon: Gift },
  { key: 'skills', label: 'Skill-based', icon: Wrench },
  { key: 'campaigns', label: 'Campaigns', icon: Megaphone },
  { key: 'mine', label: 'My Activities', icon: ListChecks },
];

const DONATION_ICONS: Record<DonationKey, LucideIcon> = {
  books: BookOpen,
  clothes: Shirt,
  stationery: PenTool,
  toys: Puzzle,
  plants: Leaf,
  other: Package,
};

const SKILL_ICONS: Record<string, LucideIcon> = {
  Coding: Laptop,
  Design: Palette,
  Photography: Camera,
  Teaching: GraduationCap,
  'Content writing': FileText,
};

export default function OpportunitiesTab({
  ctx,
  view,
  setView,
  embedded = false,
}: {
  ctx: DashCtx;
  view: OppView;
  setView: (v: OppView) => void;
  /** Shown inside Home: a short heading instead of the full page head. */
  embedded?: boolean;
}) {
  return (
    <div className={`mdp-opps${embedded ? ' is-embedded' : ''}`} id="mdp-opps">
      {embedded ? (
        <h2 className="mdp-opps__title">Get involved</h2>
      ) : (
        <PageHead
          eyebrow="Opportunities"
          title="Find where you can help"
          sub="Volunteer on the ground, donate useful items, or contribute a skill. Every contribution is recorded once a coordinator verifies it."
        />
      )}
      <nav className="mdp-subnav" aria-label="Opportunity types">
        {VIEWS.map((v) => (
          <button key={v.key} className={view === v.key ? 'is-on' : ''} onClick={() => setView(v.key)} aria-current={view === v.key ? 'page' : undefined}>
            <v.icon size={15} /> <RandomLetterSwap label={v.label} />
          </button>
        ))}
      </nav>

      {view === 'volunteer' && <VolunteerView ctx={ctx} />}
      {view === 'donate' && <DonateView ctx={ctx} />}
      {view === 'skills' && <SkillsView ctx={ctx} />}
      {view === 'campaigns' && <CampaignsView ctx={ctx} />}
      {view === 'mine' && <MineView ctx={ctx} />}
    </div>
  );
}

/* ── Volunteer & events ── */
/** Reads the field role key back out of a mission activity's detail line ("Role: media"). */
const roleOf = (detail?: string): FieldRole => {
  const key = detail?.match(/Role:\s*(\w+)/)?.[1] as FieldRole | undefined;
  return key && key in FIELD_ROLES ? key : 'ground';
};

function VolunteerView({ ctx }: { ctx: DashCtx }) {
  const { hasActivity, notify, profile, hub } = ctx;
  const { data: allEvents, loading: eventsLoading } = useEvents();
  const { data: missions, loading: missionsLoading, reload: reloadMissions } = useMissions();
  const { data: dispatch } = useEventDispatch();
  const events = allEvents.filter((e) => e.status !== 'COMPLETED');
  const { register, modal } = useEventRegister(hub);

  return (
    <>
      {modal}
      <SectionHead title="On-ground missions" sub="Pick your field role and claim a spot — your squad is mobilizing." />
      {!missionsLoading && missions.length === 0 && <p className="mdx-muted">No missions are open right now — check back soon.</p>}
      <div className="sq-grid">
        {missions.map((m, i) => {
          const act = hasActivity(`mission:${m.id}`);
          return (
            <SquadDispatch
              key={m.id}
              mission={m}
              index={i}
              avatar={profile.avatar}
              joinedRole={act ? roleOf(act.detail) : null}
              waitlisted={Boolean(act?.detail?.startsWith('Waitlisted'))}
              onClaim={async (role) => {
                const r = FIELD_ROLES[role];
                const status = await hub.claimMission(m.id, role);
                reloadMissions();
                if (status) notify(status === 'WAITLISTED' ? 'You’re on the waitlist' : 'You’re in the squad', `${m.title} — ${r.emoji} ${r.label}.`);
              }}
              onLeave={async () => {
                await hub.leaveMission(m.id);
                reloadMissions();
                notify('You left the squad', m.title);
              }}
            />
          );
        })}
      </div>

      {!eventsLoading && events.length === 0 ? (
        <p className="mdx-muted">No upcoming events yet.</p>
      ) : (
        <FieldBoard
          events={events}
          dispatch={dispatch}
          isIn={(id) => Boolean(hasActivity(`event:${id}`))}
          onToggle={async (e) => {
            if (hasActivity(`event:${e.id}`)) {
              await hub.cancelEvent(e.id);
              notify('Registration cancelled', e.title);
            } else {
              register(e, (status) => {
                if (status) notify(status === 'WAITLISTED' ? 'You’re on the waitlist' : 'You’re on the list', e.title);
              });
            }
          }}
        />
      )}
    </>
  );
}

/* ── Donate & share ── */
function DonateView({ ctx }: { ctx: DashCtx }) {
  const [cat, setCat] = useState<DonationKey>('books');
  const [qty, setQty] = useState(1);
  const [desc, setDesc] = useState('');
  const [drop, setDrop] = useState(DROP_POINTS[0]);
  const pledges = ctx.stats.all.filter((c) => c.type === 'donation');

  const submit = async () => {
    await ctx.hub.donate({ category: cat, quantity: qty, dropPoint: drop, description: desc.trim() });
    setQty(1);
    setDesc('');
  };

  return (
    <div className="mdp-grid mdp-grid--main">
      <section className="mdp-card">
        <SectionHead title="What would you like to give?" sub="Useful, clean and in working condition — every item goes to a family or school." />
        <div className="mdp-donate-cats" role="radiogroup" aria-label="Donation category">
          {DONATION_CATEGORIES.map((c) => {
            const Icon = DONATION_ICONS[c.key];
            return (
              <button key={c.key} role="radio" aria-checked={cat === c.key} className={cat === c.key ? 'is-on' : ''} onClick={() => setCat(c.key)}>
                <Icon size={20} />
                <strong>{c.label}</strong>
                <small>{c.hint}</small>
              </button>
            );
          })}
        </div>
        <div className="mdx-fields">
          <label>
            <span>Quantity</span>
            <input type="number" min={1} max={500} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))} />
          </label>
          <label>
            <span>Drop-off / pick-up</span>
            <select value={drop} onChange={(e) => setDrop(e.target.value)}>
              {DROP_POINTS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label className="mdx-fields__wide">
            <span>Short description (optional)</span>
            <input value={desc} maxLength={80} placeholder="e.g. Class 6 maths textbooks" onChange={(e) => setDesc(e.target.value)} />
          </label>
        </div>
        <div className="mdp-form-foot">
          <span className="mdx-muted">
            <CircleCheck size={13} /> Verified at the desk before it's recorded
          </span>
          <button className="mdx-btn" onClick={submit}>
            <Gift size={16} /> Register donation
          </button>
        </div>
      </section>

      <section className="mdp-card">
        <SectionHead title="Your donations" />
        {pledges.length === 0 ? (
          <div className="mdp-empty">
            <Gift size={22} />
            <p>Nothing registered yet.</p>
          </div>
        ) : (
          <ul className="mdp-list">
            {pledges.map((p) => (
              <li key={p.id}>
                <span className={`mdp-list__icon ${p.status === 'verified' ? 'is-ok' : 'is-wait'}`}>
                  {p.status === 'verified' ? <CircleCheck size={16} /> : <Clock size={16} />}
                </span>
                <div>
                  <strong>{p.title}</strong>
                  <small>{fmtDate(p.date)}</small>
                </div>
                <span className={`mdp-status is-${p.status}`}>{p.status === 'verified' ? 'Verified' : p.status === 'pending' ? 'Pending verification' : 'Not accepted'}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ── Skill-based ── */
function SkillsView({ ctx }: { ctx: DashCtx }) {
  const mine = ctx.profile.skills ?? [];
  const [filter, setFilter] = useState<string>('all');
  const list = ctx.hub.skillRequests.filter((r) => filter === 'all' || r.skill === filter).sort(
    (a, b) => Number(mine.includes(b.skill)) - Number(mine.includes(a.skill)),
  );

  return (
    <>
      <div className="mdp-chips">
        <button className={filter === 'all' ? 'is-on' : ''} onClick={() => setFilter('all')}>
          All skills
        </button>
        {SKILLS.map((s) => {
          const Icon = SKILL_ICONS[s];
          return (
            <button key={s} className={filter === s ? 'is-on' : ''} onClick={() => setFilter(s)}>
              <Icon size={14} /> {s}
              {mine.includes(s) && <em>yours</em>}
            </button>
          );
        })}
      </div>
      {mine.length === 0 && (
        <p className="mdp-hint">
          Tip: add your skills in <button className="mdp-link" onClick={() => ctx.go('profile')}>Profile</button> to see matching requests first.
        </p>
      )}
      {list.length === 0 && <p className="mdx-muted">No skill requests right now.</p>}
      <div className="mdp-skill-grid">
        {list.map((r) => {
          const Icon = SKILL_ICONS[r.skill];
          const act = ctx.hub.skillOffers.find((o) => o.requestId === r.id);
          return (
            <article key={r.id} className="mdp-skill">
              <header>
                <span className="mdp-skill__icon">
                  <Icon size={18} />
                </span>
                <span className="mdx-pill">{r.skill}</span>
                <span className="mdp-skill__mode">{r.mode}</span>
              </header>
              <h3>{r.title}</h3>
              <p>{r.org}</p>
              <ul className="mdx-meta">
                <li>
                  <Clock size={13} /> {r.effort}
                </li>
                <li>
                  <CalendarDays size={13} /> Due {r.deadline}
                </li>
              </ul>
              <button
                className={`mdx-btn ${act ? 'mdx-btn--done' : ''}`}
                disabled={Boolean(act)}
                onClick={() => void ctx.hub.offerSkill(r.id)}
              >
                {act ? (
                  <>
                    <CircleCheck size={16} /> Offer sent
                  </>
                ) : (
                  'Offer my skill'
                )}
              </button>
            </article>
          );
        })}
      </div>
    </>
  );
}

/* ── Campaigns ── */
// The backend lets a member join a campaign (POST campaigns/<id>/join/) and lists the ones they joined under
// "My activities", but has no member-facing list of open campaigns yet — so there is nothing to browse here.
function CampaignsView({ ctx }: { ctx: DashCtx }) {
  const joined = ctx.activities.filter((a) => a.kind === 'campaign');
  return (
    <section className="mdp-card">
      {joined.length === 0 ? (
        <div className="mdp-empty">
          <Megaphone size={22} />
          <p>Campaigns you join will show up here. Open campaigns are announced by the JAAGO team.</p>
        </div>
      ) : (
        <ul className="mdp-list">
          {joined.map((a) => (
            <li key={a.id}>
              <span className="mdp-list__icon">
                <Megaphone size={16} />
              </span>
              <div>
                <strong>{a.title}</strong>
                <small>{a.when}</small>
              </div>
              <span className="mdp-status is-upcoming">Joined</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ── My activities ── */
type MineFilter = ActivityStatus | 'certificates';

function MineView({ ctx }: { ctx: DashCtx }) {
  const [f, setF] = useState<MineFilter>('upcoming');
  const { activities, stats } = ctx;
  const counts = {
    upcoming: activities.filter((a) => a.status === 'upcoming').length,
    pending: activities.filter((a) => a.status === 'pending').length + stats.pending.length,
    completed: stats.verified.length,
  };
  const t = badgeFor(ctx.profile);

  return (
    <section className="mdp-card">
      <div className="mdp-seg" role="tablist">
        {(['upcoming', 'pending', 'completed', 'certificates'] as MineFilter[]).map((k) => (
          <button key={k} role="tab" aria-selected={f === k} className={f === k ? 'is-on' : ''} onClick={() => setF(k)}>
            {k === 'certificates' ? 'Certificates' : STATUS_LABEL[k as ActivityStatus].split(' ')[0]}
            {k !== 'certificates' && <em>{counts[k as ActivityStatus]}</em>}
          </button>
        ))}
      </div>

      {f === 'upcoming' || f === 'pending' ? (
        (() => {
          const list = activities.filter((a) => a.status === f);
          const legacy = f === 'pending' ? stats.pending : [];
          if (!list.length && !legacy.length)
            return (
              <div className="mdp-empty">
                <ListChecks size={22} />
                <p>{f === 'upcoming' ? 'No upcoming activities.' : 'Nothing waiting for verification.'}</p>
              </div>
            );
          return (
            <ul className="mdp-list">
              {list.map((a) => (
                <li key={a.id}>
                  <span className={`mdp-list__icon ${f === 'pending' ? 'is-wait' : ''}`}>
                    {f === 'pending' ? <Clock size={16} /> : <CalendarDays size={16} />}
                  </span>
                  <div>
                    <strong>{a.title}</strong>
                    <small>
                      {a.when}
                      {a.detail ? ` · ${a.detail}` : ''}
                    </small>
                  </div>
                  {a.kind !== 'campaign' && (
                    <button
                      className="mdp-link mdp-link--muted"
                      onClick={() => {
                        const [kind, id] = a.refId.split(':');
                        void (kind === 'event' ? ctx.hub.cancelEvent(id) : ctx.hub.leaveMission(id));
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </li>
              ))}
              {legacy.map((c) => (
                <li key={c.id}>
                  <span className="mdp-list__icon is-wait">
                    <Clock size={16} />
                  </span>
                  <div>
                    <strong>{c.title}</strong>
                    <small>Submitted {fmtDate(c.date)}</small>
                  </div>
                  <span className="mdp-status is-pending">Pending</span>
                </li>
              ))}
            </ul>
          );
        })()
      ) : f === 'completed' ? (
        <ul className="mdp-list">
          {stats.verified.map((c) => (
            <li key={c.id}>
              <span className="mdp-list__icon is-ok">
                <CircleCheck size={16} />
              </span>
              <div>
                <strong>{c.title}</strong>
                <small>
                  {fmtDate(c.date)} · {c.verifiedBy}
                </small>
              </div>
              <b className="mdp-pts">
                <CircleCheck size={13} /> Verified
              </b>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mdp-certs">
          {TIERS.slice(1).map((tier, i) => {
            const earned = t.index >= i + 1;
            return (
              <div key={tier.name} className={`mdp-cert ${earned ? 'is-earned' : ''}`} style={{ ['--tier' as string]: tier.color }}>
                <span className="mdp-cert__icon">{earned ? <Award size={20} /> : <Lock size={18} />}</span>
                <strong>{tier.name}</strong>
                <small>{earned ? 'Certificate issued' : `Unlocks in semester ${tier.min}`}</small>
                <button className="mdp-link" disabled={!earned} onClick={() => void requestCertificate(ctx, tier.min)}>
                  <Download size={13} /> {earned ? 'Download' : 'Locked'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
