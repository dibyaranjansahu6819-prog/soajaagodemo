import { useEffect, useState } from 'react';
import { Ticket, MapPin, Clock, UserRound, Zap, Megaphone, Leaf, Sparkles, ChevronRight } from 'lucide-react';
import QRCode from '../../components/ui/QRCode';
import type { MemberProfile } from '../memberAuth';
import type { MyActivity } from '../memberImpact';
import { useMemberQr } from '../useMemberQr';
import { useEventDispatch, useLiveWire, useMissionBrief } from '../fieldHooks';
import { useEvents, useMissions } from '../../lib/publicData';
import { apiGet } from '../../lib/api';
import { useApi } from '../../lib/useApi';

/** Meeting point + lead for the activity behind a pass, from whatever we know about it. */
function usePassDetails(a: MyActivity | undefined) {
  const [type, rawId] = (a?.refId ?? '').split(':');
  const brief = useMissionBrief(type === 'mission' ? rawId : null).data;
  const { data: events } = useEvents();
  const { data: missions } = useMissions();
  const { data: dispatch } = useEventDispatch();
  if (!a) return null;
  if (brief) return { where: brief.meetup, when: brief.time, lead: brief.lead.replace(/^Lead:\s*/, '') };
  const ev = type === 'event' ? events.find((e) => e.id === rawId) : undefined;
  if (ev) return { where: ev.venue, when: `${ev.date} · ${ev.startTime}`, lead: dispatch[ev.id]?.note.replace(/^\S+\s/, '') ?? 'Event coordinator' };
  const m = type === 'mission' ? missions.find((x) => x.id === rawId) : undefined;
  if (m) return { where: m.location, when: `${m.startDate} – ${m.endDate}`, lead: 'Mission coordinator' };
  return { where: 'Shared by your coordinator', when: a.when, lead: 'Your coordinator' };
}

/** "Your next mission pass" — a ticket for the next drive with the attendance QR to scan on site. */
export function FieldPass({ profile, upcoming, onBrowse }: { profile: MemberProfile; upcoming: MyActivity[]; onBrowse: () => void }) {
  const next = upcoming[0];
  const d = usePassDetails(next);
  const qr = useMemberQr();
  return (
    <section className="mdp-card fp">
      <header className="hb-head">
        <span className="hb-head__icon is-green">
          <Ticket size={18} />
        </span>
        <div>
          <h2>Your next mission pass</h2>
          <p>Show it to the coordinator on site — they scan it for verified hours</p>
        </div>
        {upcoming.length > 0 && <span className="hb-count">{upcoming.length}</span>}
      </header>

      {next && d ? (
        (() => {
          return (
            <div className="fp-ticket">
              <div className="fp-ticket__top">
                <span>SOA JAAGO · Volunteer pass</span>
                <span>{profile.jaagoId}</span>
              </div>
              <div className="fp-ticket__main">
                <strong>{next.title}</strong>
                <span>
                  <MapPin size={13} /> {d.where}
                </span>
                <span>
                  <Clock size={13} /> {d.when}
                </span>
                <span>
                  <UserRound size={13} /> {d.lead}
                </span>
                {next.detail && <em>{next.detail}</em>}
              </div>
              <div className="fp-tear" aria-hidden="true" />
              <div className="fp-ticket__qr">
                {qr.payload ? <QRCode value={qr.payload} size={92} /> : <small>{qr.error ?? 'Loading your code…'}</small>}
                <div>
                  <b>{profile.name}</b>
                  <small>{qr.code ? `Code ${qr.code} · changes in ${qr.secondsLeft}s` : 'Show this to the coordinator on site'}</small>
                </div>
              </div>
            </div>
          );
        })()
      ) : (
        <div className="fp-ticket is-blank">
          <div className="fp-ticket__top">
            <span>SOA JAAGO · Volunteer pass</span>
            <span>{profile.jaagoId}</span>
          </div>
          <div className="fp-ticket__main">
            <strong>No pass yet</strong>
            <span>Claim a spot in a squad below and your pass appears here, ready to scan.</span>
          </div>
          <button className="mdx-btn" onClick={onBrowse}>
            Find a squad <ChevronRight size={15} />
          </button>
        </div>
      )}

      {upcoming.length > 1 && (
        <ul className="fp-more">
          {upcoming.slice(1).map((a) => (
            <li key={a.id}>
              <Ticket size={13} /> {a.title} <small>{a.when}</small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const WIRE_LOOK = {
  win: { icon: Sparkles, color: '#16a34a' },
  field: { icon: Leaf, color: '#0891b2' },
  notice: { icon: Megaphone, color: '#ea580c' },
} as const;

/** "The Live Wire" — field wins and core-committee notices; a new item drifts to the top every few seconds. */
export function LiveWire() {
  const { data: wire } = useLiveWire();
  const { data: updates } = useApi<{ updates: { id: number; title: string; body: string; date: string }[] }>('community/updates', () => apiGet('community/updates/'));
  const notices = (updates?.updates ?? []).map((u) => ({
    id: `u${u.id}`,
    kind: 'notice' as const,
    when: u.date,
    place: 'Core committee',
    text: `${u.title} — ${u.body}`,
  }));
  const items = [...wire, ...notices];
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    if (items.length < 2) return;
    const id = window.setInterval(() => setOffset((o) => (o + 1) % items.length), 6000);
    return () => window.clearInterval(id);
  }, [items.length]);
  const shown = items.length ? Array.from({ length: Math.min(4, items.length) }, (_, k) => items[(offset + k) % items.length]) : [];

  return (
    <section className="mdp-card lw">
      <header className="hb-head">
        <span className="hb-head__icon is-orange">
          <Zap size={18} />
        </span>
        <div>
          <h2>The Live Wire</h2>
          <p>What JAAGO squads are doing right now</p>
        </div>
        <span className="lw-live">
          <i /> Live
        </span>
      </header>
      {shown.length === 0 && <p className="mdx-muted" style={{ padding: '8px 4px' }}>Nothing on the wire yet — field updates appear here as they happen.</p>}
      <ul className="lw-list">
        {shown.map((w, k) => {
          const L = WIRE_LOOK[w.kind];
          return (
            <li key={`${w.id}-${offset}`} className={k === 0 ? 'is-new' : ''} style={{ ['--c' as string]: L.color, ['--i' as string]: k }}>
              <span className="lw-dot">
                <L.icon size={14} />
              </span>
              <div>
                <small>
                  {w.kind === 'notice' ? 'Notice from the core committee' : `${w.when} · ${w.place}`}
                </small>
                <p>{w.text}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
