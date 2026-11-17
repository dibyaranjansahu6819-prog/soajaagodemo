import { useState } from 'react';
import { UserRoundCheck, Lock, ShieldAlert, Link2 } from 'lucide-react';
import { addVouch, readVouchesGiven, REG_NO_PATTERN, type CommunityAccess } from '../communityAccess';
import { fmtDate } from './shared';

const JAAGO_ID = /^JG-\d{4}-\d{4}$/i;

/**
 * "Get someone verified" — a trusted member vouches for a new SOA JAAGO member so they can post in
 * Jaago Voices. Every vouch is recorded with the voucher's ID, so the chain of trust can always
 * be traced back to the core team.
 */
export default function VouchCard({ access, myId, onDone }: { access: CommunityAccess; myId: string; onDone: (msg: string) => void }) {
  const [jaagoId, setJaagoId] = useState('');
  const [regNo, setRegNo] = useState('');
  const [note, setNote] = useState('');
  const [agree, setAgree] = useState(false);
  const [given, setGiven] = useState(readVouchesGiven);
  const trusted = access.level === 'trusted';
  const idOk = JAAGO_ID.test(jaagoId.trim()) && jaagoId.trim().toUpperCase() !== myId.toUpperCase();
  const valid = idOk && REG_NO_PATTERN.test(regNo) && note.trim().length >= 8 && agree;

  const submit = () => {
    if (!valid) return;
    addVouch({ jaagoId: jaagoId.trim().toUpperCase(), regNo, note: note.trim() });
    setGiven(readVouchesGiven());
    setJaagoId('');
    setRegNo('');
    setNote('');
    setAgree(false);
    onDone('Vouch recorded — the member can post once they have 2 verified offline activities.');
  };

  return (
    <section className="mdx-card vc">
      <h2 className="mdp-settings__title">
        <UserRoundCheck size={16} /> Get someone verified
      </h2>
      {!trusted ? (
        <p className="vc-locked">
          <Lock size={14} /> Only trusted members can vouch. You become trusted after 2 offline JAAGO activities and a vouch from a trusted
          member — the main admin set up the first trusted bearers, and the chain grows from there.
        </p>
      ) : (
        <>
          <p className="mdx-muted">Vouch for an SOA student you know from JAAGO activities, so they can post and reply in Jaago Voices.</p>
          <div className="mdx-fields">
            <label>
              <span>Their JAAGO ID</span>
              <input value={jaagoId} placeholder="JG-2026-0042" onChange={(e) => setJaagoId(e.target.value)} />
            </label>
            <label>
              <span>Their SOA registration number</span>
              <input inputMode="numeric" maxLength={10} value={regNo} placeholder="10 digits" onChange={(e) => setRegNo(e.target.value.replace(/\D/g, ''))} />
            </label>
            <label className="mdx-fields__wide">
              <span>How do you know them?</span>
              <input maxLength={120} value={note} placeholder="e.g. Same branch; we ran the Khandagiri class together" onChange={(e) => setNote(e.target.value)} />
            </label>
          </div>
          <div className="vc-warn">
            <ShieldAlert size={16} />
            <p>
              <b>You are vouching on your own responsibility.</b> Your JAAGO ID is saved with this vouch. If this member is found guilty of
              harmful activity, the JAAGO team will contact you as the person who gave them access.
            </p>
          </div>
          <label className="vc-check">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>I know this person, they are an SOA student, and I accept responsibility for this vouch.</span>
          </label>
          <div className="mdx-form__foot">
            <span className="mdx-muted">
              <Link2 size={13} /> Your vouch: {access.trust?.voucherName} → you → them
            </span>
            <button className="mdx-btn" disabled={!valid} onClick={submit}>
              Vouch for them
            </button>
          </div>
        </>
      )}
      {given.length > 0 && (
        <ul className="vc-list">
          {given.map((v) => (
            <li key={`${v.jaagoId}-${v.at}`}>
              <b>{v.jaagoId}</b> <small>· {fmtDate(v.at)}</small>
              <span>{v.note}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
