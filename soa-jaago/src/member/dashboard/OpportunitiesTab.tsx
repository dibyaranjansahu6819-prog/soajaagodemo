import { useState } from 'react';
import {
  MapPin, CalendarDays, Users, CircleCheck, HandHeart, Gift, Wrench, Megaphone, ListChecks, Clock,
  BookOpen, Shirt, PenTool, Puzzle, Leaf, Package, Laptop, Palette, Camera, GraduationCap, FileText, Award,
  Download, Lock,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { MISSIONS, EVENTS } from '../../data/mockData';
import {
  CAMPAIGNS, DONATION_CATEGORIES, DROP_POINTS, SKILLS, SKILL_REQUESTS, TIERS, tierFor,
} from '../memberImpact';
import type { DonationKey, ActivityStatus } from '../memberImpact';
import { PageHead, SectionHead, STATUS_LABEL, fmtDate } from './shared';
import type { DashCtx, OppView } from './shared';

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
          sub="Volunteer on the ground, donate useful items, or contribute a skill. Points are credited only after a coordinator verifies your contribution."
        />
      )}
      <nav className="mdp-subnav" aria-label="Opportunity types">
        {VIEWS.map((v) => (
          <button key={v.key} className={view === v.key ? 'is-on' : ''} onClick={() => setView(v.key)} aria-current={view === v.key ? 'page' : undefined}>
            <v.icon size={15} /> {v.label}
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
function VolunteerView({ ctx }: { ctx: DashCtx }) {
  const { hasActivity, addActivity, removeActivity, notify } = ctx;
  const events = EVENTS.filter((e) => e.status !== 'COMPLETED');

  const toggleMission = (id: string, title: string, when: string) => {
    if (hasActivity(id)) {
      removeActivity(id);
      notify('Registration cancelled', title);
    } else {
      addActivity({ refId: id, kind: 'mission', title, when, status: 'upcoming', detail: 'Show your QR at the venue' });
      notify('Registered', `${title} — show your QR at the venue to log verified hours.`);
    }
  };

  return (
    <>
      <SectionHead title="On-ground missions" sub="Register, attend, and your hours are verified by QR scan." />
      <div className="mdp-mission-grid">
        {MISSIONS.map((m) => {
          const isIn = Boolean(hasActivity(m.id));
          const fill = Math.min(100, Math.round((m.volunteers.current / m.volunteers.total) * 100));
          return (
            <article key={m.id} className={`mdp-mission ${isIn ? 'is-in' : ''}`}>
              <div className="mdp-mission__img">
                <img src={m.image} alt="" loading="lazy" />
                <span className="mdx-pill mdx-pill--solid">{m.pillar}</span>
              </div>
              <div className="mdp-mission__body">
                <h3>{m.title}</h3>
                <p>{m.description}</p>
                <ul className="mdx-meta">
                  <li>
                    <MapPin size={13} /> {m.location}
                  </li>
                  <li>
                    <CalendarDays size={13} /> {m.startDate} – {m.endDate}
                  </li>
                </ul>
                <div className="mdx-mission__vol">
                  <span>
                    <Users size={13} /> {m.volunteers.current}/{m.volunteers.total} volunteers
                  </span>
                  <div className="mdx-meter mdx-meter--thin">
                    <span style={{ width: `${fill}%` }} />
                  </div>
                </div>
                <button className={`mdx-btn ${isIn ? 'mdx-btn--done' : ''}`} onClick={() => toggleMission(m.id, m.title, `${m.startDate} – ${m.endDate}`)}>
                  {isIn ? (
                    <>
                      <CircleCheck size={16} /> Registered
                    </>
                  ) : (
                    'Register'
                  )}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <SectionHead title="Events" sub="Camps, drives and drop-in sessions" />
      <div className="mdp-events">
        {events.map((e) => {
          const isIn = Boolean(hasActivity(e.id));
          return (
            <article key={e.id} className="mdp-event">
              <img src={e.image} alt="" loading="lazy" />
              <div className="mdp-event__body">
                <div className="mdp-event__tags">
                  <span className="mdx-pill">{e.category}</span>
                  {e.status === 'LIVE' && <span className="mdp-live">Live now</span>}
                </div>
                <h3>{e.title}</h3>
                <ul className="mdx-meta">
                  <li>
                    <CalendarDays size={13} /> {e.date} · {e.startTime}
                  </li>
                  <li>
                    <MapPin size={13} /> {e.venue}
                  </li>
                </ul>
              </div>
              <button
                className={`mdx-btn ${isIn ? 'mdx-btn--done' : ''}`}
                onClick={() => {
                  if (isIn) removeActivity(e.id);
                  else {
                    addActivity({ refId: e.id, kind: 'event', title: e.title, when: `${e.date} · ${e.startTime}`, status: 'upcoming' });
                    notify('Event registration confirmed', e.title);
                  }
                }}
              >
                {isIn ? (
                  <>
                    <CircleCheck size={16} /> Going
                  </>
                ) : (
                  'Register'
                )}
              </button>
            </article>
          );
        })}
      </div>
    </>
  );
}

/* ── Donate & share ── */
function DonateView({ ctx }: { ctx: DashCtx }) {
  const [cat, setCat] = useState<DonationKey>('books');
  const [qty, setQty] = useState(1);
  const [desc, setDesc] = useState('');
  const [drop, setDrop] = useState(DROP_POINTS[0]);
  const pledges = ctx.activities.filter((a) => a.kind === 'donation');
  const catLabel = DONATION_CATEGORIES.find((c) => c.key === cat)?.label ?? 'Items';

  const submit = () => {
    const title = `${qty} × ${catLabel}${desc ? ` — ${desc}` : ''}`;
    ctx.addActivity({ refId: `don-${Date.now()}`, kind: 'donation', title, when: drop, status: 'pending', detail: 'Awaiting check at the donation desk' });
    ctx.notify('Donation registered', 'Drop it off and our desk will verify it — points are credited after the check.');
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
            <CircleCheck size={13} /> Verified at the desk before points are added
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
                <span className="mdp-list__icon is-wait">
                  <Clock size={16} />
                </span>
                <div>
                  <strong>{p.title}</strong>
                  <small>{p.when}</small>
                </div>
                <span className={`mdp-status is-${p.status}`}>{STATUS_LABEL[p.status]}</span>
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
  const list = SKILL_REQUESTS.filter((r) => filter === 'all' || r.skill === filter).sort(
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
      <div className="mdp-skill-grid">
        {list.map((r) => {
          const Icon = SKILL_ICONS[r.skill];
          const act = ctx.hasActivity(r.id);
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
                onClick={() => {
                  if (act) ctx.removeActivity(r.id);
                  else {
                    ctx.addActivity({ refId: r.id, kind: 'skill', title: r.title, when: `Due ${r.deadline}`, status: 'pending', detail: r.org });
                    ctx.notify('Offer sent', `${r.org} will confirm and share the brief.`);
                  }
                }}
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
function CampaignsView({ ctx }: { ctx: DashCtx }) {
  return (
    <div className="mdp-campaigns">
      {CAMPAIGNS.map((c) => {
        const isIn = Boolean(ctx.hasActivity(c.id));
        return (
          <article key={c.id} className="mdp-campaign">
            <div className="mdp-campaign__img">
              <img src={c.image} alt="" loading="lazy" />
              <span className="mdx-pill mdx-pill--solid">{c.cause}</span>
            </div>
            <div className="mdp-campaign__body">
              <h3>{c.title}</h3>
              <div className="mdp-campaign__goal">
                <span>
                  Goal: <b>{c.goal}</b>
                </span>
                <span>{c.progress}%</span>
              </div>
              <div className="mdx-meter">
                <span style={{ width: `${c.progress}%` }} />
              </div>
              <div className="mdp-form-foot">
                <span className="mdx-muted">
                  <CalendarDays size={13} /> Ends {c.ends}
                </span>
                <button
                  className={`mdx-btn ${isIn ? 'mdx-btn--done' : ''}`}
                  onClick={() => {
                    if (isIn) ctx.removeActivity(c.id);
                    else {
                      ctx.addActivity({ refId: c.id, kind: 'campaign', title: c.title, when: `Until ${c.ends}`, status: 'upcoming' });
                      ctx.notify('Joined campaign', c.title);
                    }
                  }}
                >
                  {isIn ? (
                    <>
                      <CircleCheck size={16} /> Joined
                    </>
                  ) : (
                    'Join campaign'
                  )}
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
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
  const t = tierFor(stats.lifetime);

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
                  <button className="mdp-link mdp-link--muted" onClick={() => ctx.removeActivity(a.refId)}>
                    Cancel
                  </button>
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
              <b className="mdp-pts">+{c.points}</b>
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
                <small>{earned ? 'Certificate issued' : `Unlocks at ${tier.min} pts`}</small>
                <button className="mdp-link" disabled={!earned} onClick={() => ctx.notify('Certificate download', 'Your PDF certificate will be generated by the JAAGO office.')}>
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
