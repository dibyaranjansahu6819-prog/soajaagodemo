// Main admin → manage local admins (add, assign team, disable, remove).
import { useState } from 'react';
import { UserPlus, QrCode, Megaphone, Power, Trash2, KeyRound } from 'lucide-react';
import { getLocalAdmins, saveLocalAdmins, TEAM_LABEL } from './adminAuth';
import type { AdminAccount, LocalTeam } from './adminAuth';
import './adminPanels.css';

const TEAM_ICON = { attendance: QrCode, events: Megaphone } as const;

function tempPassword() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 10; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export default function LocalAdminManager() {
  const [list, setList] = useState<AdminAccount[]>(() => getLocalAdmins());
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [team, setTeam] = useState<LocalTeam>('attendance');
  const [issued, setIssued] = useState<{ email: string; password: string } | null>(null);
  const [error, setError] = useState('');

  const commit = (next: AdminAccount[]) => {
    setList(next);
    saveLocalAdmins(next);
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const em = email.trim().toLowerCase();
    if (!name.trim() || !/^\S+@\S+\.\S+$/.test(em)) {
      setError('Enter a name and a valid email.');
      return;
    }
    if (list.some((a) => a.email.toLowerCase() === em) || em === 'main@soajaago.com') {
      setError('An admin with this email already exists.');
      return;
    }
    const password = tempPassword();
    commit([
      ...list,
      { id: `la-${Date.now()}`, name: name.trim(), email: em, password, role: 'local-admin', team, active: true, addedOn: new Date().toISOString().slice(0, 10) },
    ]);
    setIssued({ email: em, password });
    setName('');
    setEmail('');
  };

  const patch = (id: string, p: Partial<AdminAccount>) => commit(list.map((a) => (a.id === id ? { ...a, ...p } : a)));

  const counts = {
    attendance: list.filter((a) => a.team === 'attendance' && a.active).length,
    events: list.filter((a) => a.team === 'events' && a.active).length,
  };

  return (
    <div className="md-subview">
      <div className="md-subview-header">
        <div>
          <h2>Local Admins</h2>
          <p>Appoint local admins and choose their team. Attendance team scans member QR codes; event team updates hero posters and landing details (sent to you for approval).</p>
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
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sneha Das" />
          </label>
          <label>
            <span>Email</span>
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@soajaago.com" />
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
          {error && <p className="ap-error">{error}</p>}
          <button className="btn btn-primary">Create account</button>
          {issued && (
            <div className="ap-issued">
              <KeyRound size={16} />
              <div>
                <strong>Share these once, privately</strong>
                <span>
                  {issued.email} · temporary password <code>{issued.password}</code>
                </span>
                <small>Demo only — in production an invite email lets them set their own password.</small>
              </div>
            </div>
          )}
        </form>

        <div className="card ap-card ap-list">
          <h3>All local admins ({list.length})</h3>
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
              {list.map((a) => {
                const t = a.team ?? 'attendance';
                return (
                  <tr key={a.id} className={a.active ? '' : 'is-off'}>
                    <td>
                      <strong>{a.name}</strong>
                      <small>{a.email}</small>
                    </td>
                    <td>
                      <select value={t} onChange={(e) => patch(a.id, { team: e.target.value as LocalTeam })} aria-label={`Team for ${a.name}`}>
                        <option value="attendance">Attendance</option>
                        <option value="events">Event team</option>
                      </select>
                    </td>
                    <td>
                      <span className={`ap-status ${a.active ? 'is-on' : ''}`}>{a.active ? 'Active' : 'Disabled'}</span>
                    </td>
                    <td className="ap-actions">
                      <button type="button" onClick={() => patch(a.id, { active: !a.active })} title={a.active ? 'Disable' : 'Enable'}>
                        <Power size={15} />
                      </button>
                      <button
                        type="button"
                        className="is-danger"
                        title="Remove"
                        onClick={() => {
                          if (window.confirm(`Remove ${a.name}? They will no longer be able to sign in.`)) commit(list.filter((x) => x.id !== a.id));
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
