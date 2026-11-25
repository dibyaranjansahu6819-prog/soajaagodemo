// Main admin → Trust & vouch chain for Jaago Voices, on the API (admin/voices/trust/, admin/trust/*).
// Trusted = SOA student + 2 QR-verified offline activities + a vouch from a trusted member (or the main admin).
// Every vouch, revocation and voucher contact is recorded by the server.
import { Fragment, useState } from 'react';
import { ShieldCheck, UserPlus, Link2, PhoneCall, Ban, Search, QrCode } from 'lucide-react';
import { aGet, aPost, errorMessage, rows, useAdminData } from './adminApi';
import './adminPanels.css';

interface TrustRow {
  jaagoId: string;
  name: string;
  college: string;
  vouchedBy: string;
  vouchedByName: string;
  offline: number;
  needed: number;
  at: string;
  status: 'trusted' | 'pending' | 'revoked';
  note: string;
}
interface TrustResponse {
  results: TrustRow[];
  counts?: { trusted?: number; pending?: number; revoked?: number; founding?: number };
}
interface ChainLink {
  jaagoId: string;
  name: string;
  status: string;
  vouchedBy: string;
}

export default function TrustManager({ notify }: { notify: (msg: string) => void }) {
  const [q, setQ] = useState('');
  const { data, loading, error, reload } = useAdminData(() => aGet<TrustResponse>('admin/voices/trust/', { q: q.trim(), limit: 100 }), [q]);
  const flags = useAdminData(() => aGet('admin/trust/flags/', { limit: 50 }));
  const [newId, setNewId] = useState('');
  const [newNote, setNewNote] = useState('');
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [chain, setChain] = useState<ChainLink[]>([]);
  const list = data?.results ?? [];
  const counts = data?.counts ?? {};

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      notify(ok);
      reload();
      flags.reload();
    } catch (e) {
      notify(errorMessage(e));
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const id = newId.trim().toUpperCase();
    if (!/^JG-\d{4}-\d{4}$/.test(id)) return setMsg('Enter a JAAGO ID like JG-2026-0042.');
    try {
      const r = await aPost<{ trusted: string[]; alreadyTrusted: string[] }>('admin/trust/founding/', { jaagoIds: [id], note: newNote.trim() || 'Added by the main admin' });
      notify(r.trusted.length ? `${id} is now trusted (vouched by the main admin).` : `${id} was already trusted.`);
      setNewId('');
      setNewNote('');
      reload();
    } catch (err) {
      setMsg(errorMessage(err));
    }
  };

  const toggleChain = async (id: string) => {
    if (open === id) return setOpen(null);
    try {
      const r = await aGet<{ chain: ChainLink[] }>(`admin/trust/${id}/chain/`);
      setChain(r.chain);
      setOpen(id);
    } catch (e) {
      notify(errorMessage(e));
    }
  };

  const waiting = rows<{ id: number; reason: string; member: { jaagoId: string; name: string }; voucher: { jaagoId: string; name: string; mobile: string } }>(flags.data);

  return (
    <div className="md-subview">
      <div className="md-subview-header">
        <div>
          <h2>Trust & vouch chain</h2>
          <p>
            Who may post and reply in Jaago Voices, and who vouched for them. Trusted = SOA student + 2 QR-verified offline activities + a vouch from a trusted member. Only the main admin can add people
            directly.
          </p>
        </div>
      </div>

      <div className="ap-stats">
        <div>
          <ShieldCheck size={20} />
          <b>{counts.trusted ?? 0}</b>
          <span>Trusted members</span>
        </div>
        <div>
          <QrCode size={20} />
          <b>{counts.pending ?? 0}</b>
          <span>Waiting on activities or a vouch</span>
        </div>
        <div>
          <Ban size={20} />
          <b>{counts.revoked ?? 0}</b>
          <span>Revoked</span>
        </div>
      </div>

      <div className="ap-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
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
              <span>Note</span>
              <input value={newNote} onChange={(e) => setNewNote(e.target.value)} placeholder="e.g. Treasurer, SOA JAAGO" />
            </label>
            {msg && <p className="ap-error">{msg}</p>}
            <button className="btn btn-primary" type="submit">
              Make trusted
            </button>
          </form>

          <div className="card ap-card">
            <h3>
              <PhoneCall size={17} /> Vouchers to contact ({waiting.length})
            </h3>
            {waiting.length === 0 && <p className="tm-hint">Nobody to contact. A voucher appears here when someone they vouched for is removed or revoked.</p>}
            <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 8 }}>
              {waiting.map((f) => (
                <li key={f.id} style={{ fontSize: 13 }}>
                  <strong>{f.voucher.name}</strong> ({f.voucher.jaagoId}, {f.voucher.mobile}) — about {f.member.name} · {f.reason}
                  <div>
                    <button className="btn btn-outline btn-sm" onClick={() => run(() => aPost(`admin/trust/flags/${f.id}/contacted/`), 'Marked as contacted.')}>
                      Mark contacted
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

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
          {loading && <p className="ap-muted">Loading…</p>}
          {error && <p className="ap-error">{error}</p>}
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
              {list.map((r) => (
                <Fragment key={r.jaagoId}>
                  <tr className={r.status === 'revoked' ? 'is-off' : ''}>
                    <td>
                      <strong>{r.name}</strong>
                      <small>
                        {r.jaagoId} · {r.college}
                      </small>
                    </td>
                    <td>
                      <strong>{r.vouchedByName}</strong>
                      <small>
                        {r.at}
                        {r.note ? ` · ${r.note}` : ''}
                      </small>
                    </td>
                    <td>
                      {r.offline} / {r.needed}
                    </td>
                    <td>
                      <span className={`ap-status${r.status === 'trusted' ? ' is-on' : ''}${r.status === 'revoked' ? ' is-bad' : ''}`}>{r.status}</span>
                    </td>
                    <td className="ap-actions">
                      <button type="button" title="Show the chain" aria-label={`Show the vouch chain for ${r.jaagoId}`} onClick={() => void toggleChain(r.jaagoId)}>
                        <Link2 size={15} />
                      </button>
                      {r.vouchedBy !== 'main-admin' && (
                        <button type="button" title="Contact the voucher" aria-label={`Contact the voucher of ${r.jaagoId}`} onClick={() => run(() => aPost(`admin/trust/${r.jaagoId}/contact-voucher/`, { note: 'Contacted by the main admin' }), `Recorded: ${r.vouchedByName} was contacted.`)}>
                          <PhoneCall size={15} />
                        </button>
                      )}
                      {r.status !== 'revoked' && (
                        <button
                          type="button"
                          className="is-danger"
                          title="Revoke trust"
                          aria-label={`Revoke trust for ${r.jaagoId}`}
                          onClick={() => {
                            const reason = window.prompt(`Revoke ${r.name}'s Voices access? Reason (optional):`, '');
                            if (reason !== null) void run(() => aPost(`admin/trust/${r.jaagoId}/revoke/`, { reason }), `${r.jaagoId} can no longer post or vouch. Their voucher is flagged.`);
                          }}
                        >
                          <Ban size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                  {open === r.jaagoId && (
                    <tr className="tm-chainrow">
                      <td colSpan={5}>
                        <ol className="tm-chain">
                          {chain.map((c) => (
                            <li key={c.jaagoId}>
                              <b>{c.name}</b> <small>{c.jaagoId} · {c.status}</small>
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
              {!loading && list.length === 0 && (
                <tr>
                  <td colSpan={5} className="ap-muted">
                    No vouch records yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
