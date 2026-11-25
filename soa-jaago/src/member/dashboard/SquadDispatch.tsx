import RandomLetterSwap from '../../components/ui/RandomLetterSwap';
import { useState } from 'react';
import { MapPin, Clock, Wrench, Info, RotateCcw, ShieldCheck, Backpack, MessageCircle, Check, ChevronDown } from 'lucide-react';
import type { Mission } from '../../data/mockData';
import { FIELD_ROLES } from '../fieldData';
import { useMissionBrief } from '../fieldHooks';
import type { FieldRole } from '../fieldData';
import { pillarLook } from './pillarLook';

const ROLE_KEYS = Object.keys(FIELD_ROLES) as FieldRole[];

/**
 * "Squad Dispatch" — a mission card that stays minimal (title, squad roster with an empty "+ YOU"
 * slot, mobilisation meter, one button). A photo, the title and one button by default; hovering or focusing it — or tapping "Details" on touch —
 * reveals the full briefing: objective, meet-up, gear, role picker and the 3D flip to the field
 * dossier (route, safety, what to bring).
 */
export default function SquadDispatch({
  mission,
  index,
  avatar,
  joinedRole,
  waitlisted = false,
  onClaim,
  onLeave,
}: {
  mission: Mission;
  index: number;
  avatar: string;
  /** the role the member signed up with, or null if not in the squad */
  joinedRole: FieldRole | null;
  /** the member is in the squad's waiting line, not yet on the roster */
  waitlisted?: boolean;
  onClaim: (role: FieldRole) => void | Promise<void>;
  onLeave: () => void | Promise<void>;
}) {
  const [flipped, setFlipped] = useState(false);
  const [role, setRole] = useState<FieldRole | null>(null);
  const [open, setOpen] = useState(false); // touch screens have no hover: a tap shows the details
  const look = pillarLook(mission.pillar);
  const isIn = joinedRole !== null;
  // the squad brief is only readable by members who joined; others get a 404 and see the public details
  const brief = useMissionBrief(isIn && !waitlisted ? mission.id : null).data;
  const total = mission.volunteers?.total ?? 0;
  const filled = Math.min(mission.volunteers?.current ?? 0, total);
  const needed = Math.max(0, total - filled);
  const full = total > 0 && needed === 0 && !isIn;
  const readyDone = brief?.ready.filter((r) => r.done).length ?? 0;
  const readyTotal = (brief?.ready.length ?? 0) + 1;
  const mobil = Math.round(((readyDone + (total ? filled / total : 0)) / readyTotal) * 100);
  const chosen = role ?? 'ground';

  return (
    <article className={`sq${flipped ? ' is-flipped' : ''}${isIn ? ' is-in' : ''}${open ? ' is-open' : ''}`} style={{ ['--pc' as string]: look.color, ['--i' as string]: index }}>
      <div className="sq-inner">
        {/* ── front: the briefing ── */}
        <div className="sq-face sq-front" aria-hidden={flipped}>
          <div className="sq-photo">
            <img src={mission.image} alt="" loading="lazy" />
            <span className="sq-photo__tag">
              <look.icon size={13} /> {mission.pillar}
            </span>
          </div>
          <div className="sq-extra">
          <header className="sq-top">
            <span className="sq-code">
              Mission {String(index + 1).padStart(2, '0')} · {mission.pillar}
            </span>
            <span className={`sq-status${full ? ' is-full' : ''}`}>
              <i /> {full ? 'Squad full' : isIn ? (waitlisted ? 'Waitlisted' : 'You’re in') : 'Mobilizing'}
            </span>
            <button className="sq-flip" onClick={() => setFlipped(true)} aria-label="Open the field dossier">
              <Info size={14} /> Briefing
            </button>
          </header>
          </div>

          <h3 className="sq-title">
            <span className="sq-icon">
              <look.icon size={20} />
            </span>
            {mission.title}
          </h3>
          <div className="sq-extra">
          <div>
          {brief && (
            <p className="sq-obj">
              <b>Objective:</b> {brief.objective}
            </p>
          )}
          <ul className="sq-logi">
            <li>
              <MapPin size={14} /> <span>Meet-up: {brief?.meetup ?? mission.location}</span>
            </li>
            <li>
              <Clock size={14} /> <span>{brief?.time ?? `${mission.startDate} – ${mission.endDate}`}</span>
            </li>
            {brief && (
              <li>
                <Wrench size={14} /> <span>Gear: {brief.gear}</span>
              </li>
            )}
          </ul>
          </div>
          </div>

          <div className="sq-extra">
          <div>
          <div className="sq-roster">
            <small>
              Squad roster · {filled} / {total} filled
            </small>
            <div className="sq-faces">
              {filled > (isIn ? 1 : 0) && <span className="sq-more">+{filled - (isIn ? 1 : 0)}</span>}
              <span className={`sq-you${isIn ? ' is-taken' : ''}`}>
                {isIn ? <img loading="lazy" decoding="async" src={avatar} alt="You" /> : <em>+ YOU</em>}
                {!isIn && <img loading="lazy" decoding="async" className="sq-you__ghost" src={avatar} alt="" />}
              </span>
            </div>
            {brief && (
              <small className="sq-lead">
                {brief.lead} · {brief.mix}
              </small>
            )}
          </div>

          <div className="sq-meter">
            <div className="sq-meter__row">
              <span>Mobilization</span>
              <b>{mobil}% ready</b>
            </div>
            <div className="sq-meter__bar">
              <span style={{ width: `${mobil}%` }} />
            </div>
            <div className="sq-meter__list">
              {brief?.ready.map((r) => (
                <span key={r.label} className={r.done ? 'is-done' : ''}>
                  {r.done ? '✓' : '⏳'} {r.label}
                </span>
              ))}
              <span className={needed ? '' : 'is-done'}>{needed ? `⏳ ${needed} volunteers needed` : '✓ Squad complete'}</span>
            </div>
          </div>
          </div>
          </div>

          {isIn ? (
            <div className="sq-joined">
              <Check size={16} /> {waitlisted ? 'You’re on the waitlist as ' : 'You’re in as '}<b>{FIELD_ROLES[joinedRole].emoji} {FIELD_ROLES[joinedRole].label}</b>
            </div>
          ) : (
            <div className="sq-extra">
            <div className="sq-roles" role="radiogroup" aria-label="Choose your field role">
              <small>Choose your field role</small>
              <div>
                {ROLE_KEYS.map((k) => (
                  <button key={k} role="radio" aria-checked={role === k} className={role === k ? 'is-on' : ''} onClick={() => setRole(k)} title={FIELD_ROLES[k].hint}>
                    {FIELD_ROLES[k].emoji} {FIELD_ROLES[k].label}
                  </button>
                ))}
              </div>
            </div>
            </div>
          )}

          <footer className="sq-foot">
            <button className="sq-more-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              Details <ChevronDown size={14} />
            </button>
            {isIn ? (
              <button className="sq-cta is-in" onClick={onLeave}>
                Leave squad
              </button>
            ) : (
              <button className="sq-cta" onClick={() => onClaim(chosen)}>
                <RandomLetterSwap label={full ? 'Join waitlist →' : role ? `Claim spot as ${FIELD_ROLES[chosen].label} →` : 'Claim spot →'} />
              </button>
            )}
          </footer>
        </div>

        {/* ── back: the field dossier ── */}
        <div className="sq-face sq-back" aria-hidden={!flipped}>
          <header className="sq-top">
            <span className="sq-code">Field dossier · {mission.pillar}</span>
            <button className="sq-flip" onClick={() => setFlipped(false)} aria-label="Back to the briefing">
              <RotateCcw size={14} /> Back
            </button>
          </header>
          <h3 className="sq-title">{mission.title}</h3>
          {brief && (
            <>
              <div className="sq-route" aria-label={`Route: ${brief.route.join(' to ')}`}>
                {brief.route.map((stop, k) => (
                  <span key={stop} className="sq-route__stop">
                    <i>{k + 1}</i>
                    {stop}
                  </span>
                ))}
              </div>
              <div className="sq-dossier">
                <h4>
                  <ShieldCheck size={15} /> Safety
                </h4>
                <ul>
                  {brief.safety.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
                <h4>
                  <Backpack size={15} /> Bring
                </h4>
                <p>{brief.bring}</p>
                <h4>
                  <MessageCircle size={15} /> Squad group
                </h4>
                <p>{isIn ? 'Your lead adds you to the squad’s WhatsApp group before the drive.' : 'The squad group link is shared once you claim a spot.'}</p>
              </div>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
