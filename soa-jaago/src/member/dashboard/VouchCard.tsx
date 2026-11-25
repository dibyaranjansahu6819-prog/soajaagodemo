import { useCallback, useEffect, useState } from 'react';
import { UserRoundCheck, Lock, ShieldAlert, Link2 } from 'lucide-react';
import { REG_NO_PATTERN } from '../communityAccess';
import { voices } from '../voices';
import { errorMessage } from '../../lib/api';
import { fmtDate } from './shared';

const JAAGO_ID = /^JG-\d{4}-\d{4}$/i;

type Trust = Awaited<ReturnType<typeof voices.trust>>;

/**
 * "Get someone verified" — a trusted member vouches for a new SOA JAAGO member so they can post in
 * Jaago Voices. Every vouch is recorded with the voucher's ID on the server, so the chain of trust can
 * always be traced back to the core team.
 */
export default function VouchCard({ myId, onDone }: { myId: string; onDone: (msg: string) => void }) {
  const [trust, setTrust] = useState<Trust | null>(null);
  const [jaagoId, setJaagoId] = useState('');
  const [regNo, setRegNo] = useState('');
  const [note, setNote] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(() => voices.trust().then(setTrust).catch(() => undefined), []);
  useEffect(() => {
    void load();
  }, [load]);
  const given = trust?.vouchesGiven ?? [];
  const trusted = Boolean(trust?.canVouch);
  const idOk = JAAGO_ID.test(jaagoId.trim()) && jaagoId.trim().toUpperCase() !== myId.toUpperCase();
  const valid = idOk && REG_NO_PATTERN.test(regNo) && note.trim().length >= 8 && agree;

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError('');
    try {
      await voices.vouch({ jaagoId: jaagoId.trim().toUpperCase(), regNo, note: note.trim() });
      setJaagoId('');
      setRegNo('');
      setNote('');
      setAgree(false);
      onDone('Vouch recorded — the member can post once they have 2 verified offline activities.');
      void load();
    } catch (e) {
      setError(errorMessage(e, 'Could not record the vouch.'));
    } finally {
      setBusy(false);
    }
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
              <input autoCapitalize="characters" autoComplete="off" value={regNo} placeholder="Letters and numbers" onChange={(e) => setRegNo(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase())} />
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
          {error && (
            <p className="mdp-hint" role="alert" style={{ color: 'var(--danger, #b91c1c)' }}>
              {error}
            </p>
          )}
          <div className="mdx-form__foot">
            <span className="mdx-muted">
              <Link2 size={13} /> Recorded against your JAAGO ID: {myId}
            </span>
            <button className="mdx-btn" disabled={!valid || busy} onClick={submit}>
              {busy ? 'Recording…' : 'Vouch for them'}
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
