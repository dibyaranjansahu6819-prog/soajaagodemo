import RandomLetterSwap from '../../components/ui/RandomLetterSwap';
import { MapPin, CalendarDays, Users, CircleCheck, ArrowRight, Radio } from 'lucide-react';
import type { EventItem } from '../../data/mockData';
import { DEFAULT_DISPATCH } from '../fieldData';
import type { EventDispatch } from '../fieldData';
import { pillarLook } from './pillarLook';

/** "Field Dispatch" — this week's events as dispatch calls with action verbs and real logistics. */
export default function FieldBoard({ events, dispatch, isIn, onToggle }: { events: EventItem[]; dispatch: Record<string, EventDispatch>; isIn: (id: string) => boolean; onToggle: (e: EventItem) => void }) {
  return (
    <section className="fd">
      <header className="fd-head">
        <span className="fd-live">
          <Radio size={14} /> Field dispatch
        </span>
        <h3>This week in Bhubaneswar</h3>
      </header>
      <ol className="fd-list">
        {events.map((e, i) => {
          const d = dispatch[e.id] ?? DEFAULT_DISPATCH;
          const look = pillarLook(e.category);
          const joined = isIn(e.id);
          const reg = e.volunteers ? e.volunteers.current : null;
          const left = e.volunteers ? Math.max(0, e.volunteers.total - (reg ?? 0)) : null;
          return (
            <li key={e.id} className={`fd-item${joined ? ' is-in' : ''}`} style={{ ['--pc' as string]: look.color, ['--i' as string]: i }}>
              <span className="fd-tile">
                <look.icon size={22} />
              </span>
              <div className="fd-body">
                <div className="fd-tags">
                  <span className="fd-tag">{d.tag}</span>
                  {e.status === 'LIVE' && <span className="mdp-live">Live now</span>}
                </div>
                <strong>{e.title}</strong>
                <span className="fd-where">
                  <MapPin size={13} /> {e.venue} · <CalendarDays size={13} /> {e.date}, {e.startTime}
                </span>
                <span className="fd-note">{d.note}</span>
                {reg !== null && (
                  <span className="fd-count">
                    <Users size={13} /> {reg} registered{left !== null ? ` · ${left ? `${left} spots left` : 'full — waitlist open'}` : ''}
                  </span>
                )}
              </div>
              <button className={`fd-cta${joined ? ' is-in' : left === 0 ? ' is-full' : ''}`} onClick={() => onToggle(e)}>
                {joined ? (
                  <>
                    <CircleCheck size={15} /> You’re on the list
                  </>
                ) : (
                  <>
                    <RandomLetterSwap label={left === 0 ? 'Join waitlist' : d.verb} /> <ArrowRight size={14} />
                  </>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
