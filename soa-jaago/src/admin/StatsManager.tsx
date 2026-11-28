import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { aGet, aPatch, aPost, aPut, errorMessage, rows, useAdminData } from './adminApi';
import './adminPanels.css';

interface StatRow {
  id: number;
  key: string;
  label: string;
  value: number;
}

interface CardText {
  id: string;
  tag: string;
  title: string;
  subtext: string;
}

/** The four "Our live impact" cards: the number's key, and the built-in text shown while a box is left empty. */
const CARDS: { id: string; key: string; label: string; tag: string; title: string; subtext: string }[] = [
  { id: 'people', key: 'peopleReached', label: 'People reached', tag: 'Community', title: 'People Reached', subtext: 'Lives touched by JAAGO volunteers' },
  { id: 'trees', key: 'treesPlanted', label: 'Trees planted', tag: 'Eco restore', title: 'Trees Planted', subtext: 'Native saplings planted by volunteers' },
  { id: 'hours', key: 'volunteerHoursLogged', label: 'Verified hours', tag: 'Campus drive', title: 'Verified Hours', subtext: 'Ground-logged by student changemakers' },
  { id: 'missions', key: 'missionsCompleted', label: 'Missions completed', tag: 'Goal met', title: 'Missions Completed', subtext: '100% ground-verified outcomes' },
];

/** Other numbers the public site shows (number only), with where each one appears. */
const OTHER: { key: string; label: string; where: string }[] = [
  { key: 'villagesCovered', label: 'Villages covered', where: 'shown in the People Reached card text' },
  { key: 'activeVolunteers', label: 'Active volunteers', where: 'footer, growth chart, Verified Hours card text, sign-in page' },
  { key: 'totalMembers', label: 'Total members', where: '"Jaago in action" and the growth chart' },
  { key: 'donors', label: 'Donors', where: 'donate section' },
  { key: 'pledgesTaken', label: 'Pledges taken', where: 'pledge section' },
];

const NUMBER_KEYS = [...CARDS.map((c) => c.key), ...OTHER.map((o) => o.key)];
const LABELS: Record<string, string> = Object.fromEntries([...CARDS, ...OTHER].map((s) => [s.key, s.label]));
const MAX = 10 ** 12;
const blankText = (): Record<string, CardText> =>
  Object.fromEntries(CARDS.map((c) => [c.id, { id: c.id, tag: '', title: '', subtext: '' }]));

/**
 * Main admin → Live impact numbers: everything in the stats on the public site. The numbers (all of them) and the text of
 * the four "Our live impact" cards (tag, title, description). An empty text box keeps the built-in text.
 */
export default function StatsManager({ notify }: { notify: (msg: string) => void }) {
  const stats = useAdminData(() => aGet('admin/stats/', { pageSize: 100 }));
  const text = useAdminData(() => aGet<{ saved: boolean; data: CardText[] | null }>('admin/site-content/impact-cards/'));
  const saved = rows<StatRow>(stats.data);
  const [nums, setNums] = useState<Record<string, string>>({});
  const [cards, setCards] = useState<Record<string, CardText>>(blankText());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const k of NUMBER_KEYS) next[k] = String(saved.find((r) => r.key === k)?.value ?? 0);
    setNums(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats.data]);

  useEffect(() => {
    const next = blankText();
    for (const t of text.data?.data ?? []) if (next[t.id]) next[t.id] = { id: t.id, tag: t.tag ?? '', title: t.title ?? '', subtext: t.subtext ?? '' };
    setCards(next);
  }, [text.data]);

  const savedValue = (key: string) => saved.find((r) => r.key === key)?.value ?? 0;
  const savedCard = (id: string): CardText => {
    const t = (text.data?.data ?? []).find((x) => x.id === id);
    return { id, tag: t?.tag ?? '', title: t?.title ?? '', subtext: t?.subtext ?? '' };
  };
  const numsChanged = NUMBER_KEYS.filter((k) => nums[k] !== undefined && Number(nums[k]) !== savedValue(k));
  const cardsChanged = CARDS.filter((c) => {
    const a = cards[c.id];
    const b = savedCard(c.id);
    return a.tag.trim() !== b.tag || a.title.trim() !== b.title || a.subtext.trim() !== b.subtext;
  });
  const changes = numsChanged.length + cardsChanged.length;
  const loading = stats.loading || text.loading;
  const badNumber = NUMBER_KEYS.find((k) => !/^\d+$/.test(nums[k] ?? '') || Number(nums[k]) > MAX);

  const save = async () => {
    if (badNumber) return setError(`${LABELS[badNumber]}: enter a whole number (0 or more).`);
    setBusy(true);
    setError('');
    try {
      for (const k of numsChanged) {
        const value = Number(nums[k]);
        const row = saved.find((r) => r.key === k);
        if (row) await aPatch(`admin/stats/${row.id}/`, { value });
        else await aPost('admin/stats/', { key: k, label: LABELS[k], value });
      }
      if (cardsChanged.length) {
        // keep a card only if something is filled in; an empty card goes back to the built-in text
        const data = CARDS.map((c) => ({ id: c.id, tag: cards[c.id].tag.trim(), title: cards[c.id].title.trim(), subtext: cards[c.id].subtext.trim() })).filter(
          (c) => c.tag || c.title || c.subtext,
        );
        await aPut('admin/site-content/impact-cards/', { data, placeholder: false });
      }
      stats.reload();
      text.reload();
      notify(`Saved ${changes} change${changes === 1 ? '' : 's'}. The site shows them now.`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const setCard = (id: string, field: 'tag' | 'title' | 'subtext', value: string) => setCards((c) => ({ ...c, [id]: { ...c[id], [field]: value } }));

  return (
    <div className="md-subview">
      <div className="md-subview-header">
        <div>
          <h2>Live impact numbers</h2>
          <p>
            The numbers and card text in “Our live impact” and the other counters on the public site. Change and save; visitors see it straight away. Numbers
            never set show 0; a text box left empty keeps the built-in text.
          </p>
        </div>
      </div>

      {(stats.error || text.error) && <p className="ap-error">{stats.error || text.error}</p>}
      {loading && <p className="ap-muted">Loading…</p>}

      <div className="ap-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        {CARDS.map((c) => (
          <div className="card ap-card" key={c.id}>
            <h3>{c.title} card</h3>
            <label>
              <span>Number</span>
              <input
                inputMode="numeric"
                value={nums[c.key] ?? ''}
                onChange={(e) => setNums({ ...nums, [c.key]: e.target.value.replace(/\D/g, '') })}
                disabled={loading || busy}
              />
            </label>
            <label>
              <span>Tag (small label on top)</span>
              <input value={cards[c.id].tag} placeholder={c.tag} maxLength={40} onChange={(e) => setCard(c.id, 'tag', e.target.value)} disabled={loading || busy} />
            </label>
            <label>
              <span>Title</span>
              <input value={cards[c.id].title} placeholder={c.title} maxLength={60} onChange={(e) => setCard(c.id, 'title', e.target.value)} disabled={loading || busy} />
            </label>
            <label>
              <span>Description</span>
              <input value={cards[c.id].subtext} placeholder={c.subtext} maxLength={120} onChange={(e) => setCard(c.id, 'subtext', e.target.value)} disabled={loading || busy} />
            </label>
          </div>
        ))}
      </div>

      <div className="card ap-card" style={{ maxWidth: 720, marginTop: 18 }}>
        <h3>Other numbers</h3>
        {OTHER.map((o) => (
          <label key={o.key}>
            <span>
              {o.label} <small style={{ fontWeight: 500, color: '#64748b' }}>· {o.where}</small>
            </span>
            <input
              inputMode="numeric"
              value={nums[o.key] ?? ''}
              onChange={(e) => setNums({ ...nums, [o.key]: e.target.value.replace(/\D/g, '') })}
              disabled={loading || busy}
            />
          </label>
        ))}
        {error && <p className="ap-error">{error}</p>}
        <button className="btn btn-primary" onClick={() => void save()} disabled={busy || loading || changes === 0}>
          <Save size={16} /> {busy ? 'Saving…' : changes ? `Save ${changes} change${changes === 1 ? '' : 's'}` : 'Save'}
        </button>
      </div>
    </div>
  );
}
