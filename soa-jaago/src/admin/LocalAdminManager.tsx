// Main admin → manage local admins (appoint, disable, unlock, remove) through the API.
// The server creates the account with no password: the local admin signs in with a one-time password e-mailed to them
// each time. (Only when the old password sign-in is switched on does the server also make a temporary password, shown once.)
import { useState } from 'react';
import { UserPlus, QrCode, Megaphone, Power, Trash2, KeyRound, LockOpen } from 'lucide-react';
import { aDelete, aPost, errorMessage, rows, aGet, useAdminData } from './adminApi';
import { TEAM_LABEL } from './adminAuth';
import type { LocalTeam } from './adminAuth';
import './adminPanels.css';

const TEAM_ICON = { attendance: QrCode, events: Megaphone } as const;

interface LocalAdminRow {
  id: number;
  name: string;
  email: string;
  team: LocalTeam;
  active: boolean;
  locked: boolean;
  mustChangePassword: boolean;
  addedOn: string;
}

export default function LocalAdminManager() {
  const { data, loading, error, reload } = useAdminData(() => aGet('admin/local-admins/', { pageSize: 100 }));
  const list = rows<LocalAdminRow>(data);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [team, setTeam] = useState<LocalTeam>('attendance');
  const [issued, setIssued] = useState<{ email: string; password: string } | null>(null);
  const [msg, setMsg] = useState('');

  const run = async (fn: () => Promise<unknown>) => {
    setMsg('');
    try {
      await fn();
      reload();
    } catch (e) {
      setMsg(errorMessage(e));
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    try {
      const r = await aPost<{ temporaryPassword?: string; temporary_password?: string; user?: { email: string } }>('admin/local-admins/', { name: name.trim(), email: email.trim().toLowerCase(), team });
      setIssued({ email: email.trim().toLowerCase(), password: r.temporaryPassword ?? r.temporary_password ?? '' });
      setName('');
      setEmail('');
      reload();
    } catch (err) {
      setMsg(errorMessage(err));
    }
  };

  const counts = {
    attendance: list.filter((a) => a.team === 'attendance' && a.active).length,
    events: list.filter((a) => a.team === 'events' && a.active).length,
  };

  return (
    <div className="md-subview">
      <div className="md-subview-header">
        <div>
          <h2>Local Admins</h2>
          <p>Appoint local admins and choose their team. Attendance team scans member QR codes; event team sends hero posters for your approval.</p>
        </div>
      </div>

      <div className="ap-stats">
        <div>
          <QrCode size={18} />
          <b>{counts.attendance}</b>
          <span>Attendance team</span>
        </div>
        <div>
          <Megaphone size={18} />
          <b>{counts.events}</b>
          <span>Event team</span>
        </div>
        <div>
          <Power size={18} />
          <b>{list.filter((a) => !a.active).length}</b>
          <span>Disabled</span>
        </div>
      </div>

      <div className="ap-grid">
        <form className="card ap-card" onSubmit={add}>
          <h3>
            <UserPlus size={18} /> Add local admin
          </h3>
          <label>
            <span>Full name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sneha Das" required />
          </label>
          <label>
            <span>Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@soajaago.com" required />
          </label>
          <div className="ap-team">
            <span>Team</span>
            <div>
              {(['attendance', 'events'] as LocalTeam[]).map((t) => {
                const Icon = TEAM_ICON[t];
                return (
                  <button type="button" key={t} className={team === t ? 'is-on' : ''} onClick={() => setTeam(t)}>
                    <Icon size={16} /> {TEAM_LABEL[t]}
                  </button>
                );
              })}
            </div>
          </div>
          {msg && <p className="ap-error">{msg}</p>}
          <button className="btn btn-primary">Create account</button>
          {issued && (
            <div className="ap-issued">
              <KeyRound size={16} />
              {issued.password ? (
                <div>
                  <strong>Share these once, privately</strong>
                  <span>
                    {issued.email} · temporary password <code>{issued.password}</code>
                  </span>
                  <small>They must change it at first sign-in. The password is not stored anywhere readable, so it cannot be shown again.</small>
                </div>
              ) : (
                <div>
                  <strong>Account created</strong>
                  <span>{issued.email}</span>
                  <small>They have no password to remember. Each time they sign in, a one-time password is emailed to this address.</small>
                </div>
              )}
            </div>
          )}
        </form>

        <div className="card ap-card ap-list">
          <h3>All local admins ({list.length})</h3>
          {loading && <p className="ap-muted">Loading…</p>}
          {error && <p className="ap-error">{error}</p>}
          <table>
            <thead>
              <tr>
                <th>Admin</th>
                <th>Team</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.id} className={a.active ? '' : 'is-off'}>
                  <td>
                    <strong>{a.name}</strong>
                    <small>{a.email}</small>
                  </td>
                  <td>{TEAM_LABEL[a.team] ?? a.team}</td>
                  <td>
                    <span className={`ap-status ${a.active ? 'is-on' : ''}`}>{a.locked ? 'Locked' : a.active ? 'Active' : 'Disabled'}</span>
                  </td>
                  <td className="ap-actions">
                    {a.locked && (
                      <button type="button" onClick={() => run(() => aPost(`admin/local-admins/${a.id}/unlock/`))} title="Unlock after failed sign-ins">
                        <LockOpen size={15} />
                      </button>
                    )}
                    <button type="button" onClick={() => run(() => aPost(`admin/local-admins/${a.id}/${a.active ? 'disable' : 'enable'}/`))} title={a.active ? 'Disable' : 'Enable'}>
                      <Power size={15} />
                    </button>
                    <button
                      type="button"
                      className="is-danger"
                      title="Remove"
                      onClick={() => window.confirm(`Remove ${a.name}? They will no longer be able to sign in.`) && run(() => aDelete(`admin/local-admins/${a.id}/`))}
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && list.length === 0 && (
                <tr>
                  <td colSpan={4} className="ap-muted">
                    No local admins yet.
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
