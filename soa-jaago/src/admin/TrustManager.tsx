// Main admin → Trust & vouch chain for Jaago Voices (README §7.2).
// At launch only the main admin can make people trusted. After that, trusted members vouch for new
// ones from their profile, and every vouch is recorded here so the chain can be traced and the
// voucher contacted if someone they let in is found guilty.
//
// ✎ SAMPLE records for the demo. PRODUCTION: read and write the `trust` table (RLS: insert allowed
// only when `vouched_by` is itself trusted, or is the main admin).
import { Fragment, useMemo, useState } from 'react';
import { ShieldCheck, UserPlus, Link2, PhoneCall, Ban, Search, QrCode } from 'lucide-react';
import { TRUSTED_SEED } from '../member/communityAccess';
import './adminPanels.css';

interface TrustRow {
  jaagoId: string;
  name: string;
  college: string;
  /** JAAGO ID of the voucher, or 'main-admin' for the founding list */
  vouchedBy: string;
  offline: number;
  at: string;
  status: 'trusted' | 'pending' | 'revoked';
  note: string;
}

const SAMPLE: TrustRow[] = [
  ...TRUSTED_SEED.map((t) => ({ jaagoId: t.jaagoId, name: t.name, college: 'SOA JAAGO core', vouchedBy: 'main-admin', offline: 12, at: '2026-08-01', status: 'trusted' as const, note: 'Founding trusted list' })),
  { jaagoId: 'JG-2026-0019', name: 'Ananya Patnaik', college: 'SOA ITER · CSE', vouchedBy: 'JG-2026-0002', offline: 9, at: '2026-08-12', status: 'trusted', note: 'Education wing lead' },
  { jaagoId: 'JG-2026-0044', name: 'Rohan Mishra', college: 'SOA IMS', vouchedBy: 'JG-2026-0003', offline: 6, at: '2026-09-02', status: 'trusted', note: 'Health wing volunteer' },
  { jaagoId: 'JG-2026-0187', name: 'Member 0187', college: 'SOA ITER · ECE', vouchedBy: 'JG-2026-0044', offline: 2, at: '2026-10-03', status: 'trusted', note: 'Same hostel wing' },
  { jaagoId: 'JG-2026-0203', name: 'Member 0203', college: 'SOA IBCS', vouchedBy: 'JG-2026-0019', offline: 3, at: '2026-10-08', status: 'trusted', note: 'Plantation drive squad' },
  { jaagoId: 'JG-2026-0312', name: 'Member 0312', college: 'SOA ITER · ME', vouchedBy: 'JG-2026-0019', offline: 1, at: '2026-11-10', status: 'pending', note: 'Needs one more offline activity' },
];

const label = (rows: TrustRow[], id: string) => (id === 'main-admin' ? 'Main admin' : `${rows.find((r) => r.jaagoId === id)?.name ?? 'Member'} (${id})`);

export default function TrustManager({ notify }: { notify: (msg: string) => void }) {
  const [rows, setRows] = useState<TrustRow[]>(SAMPLE);
  const [q, setQ] = useState('');
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => !s || `${r.jaagoId} ${r.name} ${r.college}`.toLowerCase().includes(s));
  }, [rows, q]);

  /** The chain from a member back to the main admin. */
  const chain = (id: string) => {
    const out: TrustRow[] = [];
    let cur = rows.find((r) => r.jaagoId === id);
    while (cur && out.length < 10) {
      out.push(cur);
      cur = cur.vouchedBy === 'main-admin' ? undefined : rows.find((r) => r.jaagoId === cur!.vouchedBy);
    }
    return out;
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const id = newId.trim().toUpperCase();
    if (!/^JG-\d{4}-\d{4}$/.test(id) || newName.trim().length < 2) return setError('Enter a JAAGO ID like JG-2026-0042 and a name.');
    if (rows.some((r) => r.jaagoId === id)) return setError('This member is already on the list.');
    setRows((l) => [{ jaagoId: id, name: newName.trim(), college: 'Set by main admin', vouchedBy: 'main-admin', offline: 0, at: new Date().toISOString().slice(0, 10), status: 'trusted', note: 'Added to the trusted list by the main admin' }, ...l]);
    setNewId('');
    setNewName('');
    notify(`${id} is now trusted (vouched by the main admin).`);
  };

  const revoke = (r: TrustRow) => {
    setRows((l) => l.map((x) => (x.jaagoId === r.jaagoId ? { ...x, status: 'revoked' } : x)));
    notify(`${r.jaagoId} can no longer post or vouch. Their voucher ${label(rows, r.vouchedBy)} will be contacted.`);
  };

  const counts = {
    trusted: rows.filter((r) => r.status === 'trusted').length,
    pending: rows.filter((r) => r.status === 'pending').length,
    founding: rows.filter((r) => r.vouchedBy === 'main-admin').length,
  };

  return (
    <div className="md-subview">
      <div className="md-subview-header">
        <div>
          <h2>Trust & vouch chain</h2>
          <p>
            Who may post and reply in Jaago Voices, and who vouched for them. Trusted = SOA student + 2 QR-verified offline activities + a vouch
            from a trusted member. Only the main admin can add people directly.
          </p>
        </div>
      </div>

      <div className="ap-stats">
        <div>
          <ShieldCheck size={20} />
          <b>{counts.trusted}</b>
          <span>Trusted members</span>
        </div>
        <div>
          <QrCode size={20} />
          <b>{counts.pending}</b>
          <span>Waiting on activities or a vouch</span>
        </div>
        <div>
          <UserPlus size={20} />
          <b>{counts.founding}</b>
          <span>Added by the main admin</span>
        </div>
      </div>

      <div className="ap-grid">
        <form className="card ap-card" onSubmit={add}>
          <h3>
            <UserPlus size={17} /> Add a trusted member
          </h3>
          <p className="tm-hint">Use this for the founding bearers. Everyone after them is vouched for by a trusted member from their profile.</p>
          <label>
            <span>JAAGO ID</span>
            <input value={newId} onChange={(e) => setNewId(e.target.value)} placeholder="JG-2026-0042" />
          </label>
          <label>
            <span>Name / role</span>
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Treasurer, SOA JAAGO" />
          </label>
          {error && <p className="ap-error">{error}</p>}
          <button className="btn btn-primary" type="submit">
            Make trusted
          </button>
        </form>

        <div className="card ap-card ap-list">
          <div className="tm-toolbar">
            <h3>
              <Link2 size={17} /> Vouch records
            </h3>
            <label className="tm-search">
              <Search size={15} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ID, name, college" aria-label="Search vouch records" />
            </label>
          </div>
          <table>
            <thead>
              <tr>
                <th>Member</th>
                <th>Vouched by</th>
                <th>Offline</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <Fragment key={r.jaagoId}>
                  <tr className={r.status === 'revoked' ? 'is-off' : ''}>
                    <td>
                      <strong>{r.name}</strong>
                      <small>
                        {r.jaagoId} · {r.college}
                      </small>
                    </td>
                    <td>
                      <strong>{label(rows, r.vouchedBy)}</strong>
                      <small>
                        {r.at} · {r.note}
                      </small>
                    </td>
                    <td>{r.offline} / 2</td>
                    <td>
                      <span className={`ap-status${r.status === 'trusted' ? ' is-on' : ''}${r.status === 'revoked' ? ' is-bad' : ''}`}>{r.status}</span>
                    </td>
                    <td className="ap-actions">
                      <button type="button" title="Show the chain" aria-label={`Show the vouch chain for ${r.jaagoId}`} onClick={() => setOpen(open === r.jaagoId ? null : r.jaagoId)}>
                        <Link2 size={15} />
                      </button>
                      {r.vouchedBy !== 'main-admin' && (
                        <button type="button" title="Contact the voucher" aria-label={`Contact the voucher of ${r.jaagoId}`} onClick={() => notify(`Contact request sent to ${label(rows, r.vouchedBy)}.`)}>
                          <PhoneCall size={15} />
                        </button>
                      )}
                      {r.status !== 'revoked' && (
                        <button type="button" className="is-danger" title="Revoke trust" aria-label={`Revoke trust for ${r.jaagoId}`} onClick={() => revoke(r)}>
                          <Ban size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                  {open === r.jaagoId && (
                    <tr className="tm-chainrow">
                      <td colSpan={5}>
                        <ol className="tm-chain">
                          {chain(r.jaagoId).map((c) => (
                            <li key={c.jaagoId}>
                              <b>{c.name}</b> <small>{c.jaagoId}</small>
                            </li>
                          ))}
                          <li className="is-root">
                            <b>Main admin</b> <small>founding list</small>
                          </li>
                        </ol>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
