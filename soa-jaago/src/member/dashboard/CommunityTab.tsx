import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, MessageSquare, ChevronRight, ChartBar, Plus, CircleCheck, Quote, UsersRound } from 'lucide-react';
import { spotlightDiscussions, timeAgo } from '../../data/communityData';
import { GROUPS, TEAMS, MEMBER_STORIES, COMMUNITY_POLL } from '../memberImpact';
import type { Team } from '../memberImpact';
import { PageHead, SectionHead, useStored } from './shared';
import type { DashCtx } from './shared';

export default function CommunityTab({ ctx }: { ctx: DashCtx }) {
  const [joined, setJoined] = useStored<string[]>('jaago_groups_joined', []);
  const [vote, setVote] = useStored<string | null>('jaago_member_poll_vote', null);
  const [teams, setTeams] = useStored<Team[]>('jaago_member_teams', TEAMS);
  const [creating, setCreating] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [teamCause, setTeamCause] = useState('Education');
  const discussions = spotlightDiscussions(3);
  const total = COMMUNITY_POLL.options.reduce((n, o) => n + o.votes, 0) + (vote ? 1 : 0);

  const createTeam = () => {
    const name = teamName.trim();
    if (name.length < 3) return;
    const t: Team = { id: `t-${Date.now()}`, name, cause: teamCause, lead: 'You', members: 1, max: 8 };
    setTeams((list) => [t, ...list]);
    ctx.addActivity({ refId: t.id, kind: 'team', title: `Leading team “${name}”`, when: 'Ongoing', status: 'upcoming' });
    ctx.notify('Team created', 'Invite members from your groups to fill it up.');
    setTeamName('');
    setCreating(false);
  };

  return (
    <div className="mdp-community">
      <PageHead
        eyebrow="Community"
        title="Find your people"
        sub="Join interest groups, share ideas, vote on priorities and build volunteer teams."
      >
        <Link to="/community" className="mdx-btn">
          <MessageSquare size={16} /> Open Jaago Voices
        </Link>
      </PageHead>

      <section className="mdp-block">
        <SectionHead title="Interest groups" sub={`You're in ${joined.length} of ${GROUPS.length}`} />
        <div className="mdp-groups">
          {GROUPS.map((g) => {
            const on = joined.includes(g.id);
            return (
              <article key={g.id} className="mdp-group" style={{ ['--tint' as string]: g.color }}>
                <span className="mdp-group__icon">
                  <UsersRound size={18} />
                </span>
                <h3>{g.name}</h3>
                <span className="mdx-pill">{g.cause}</span>
                <p>{g.blurb}</p>
                <div className="mdp-group__foot">
                  <small>
                    <Users size={12} /> {g.members + (on ? 1 : 0)} members
                  </small>
                  <button className={on ? 'mdp-btn-outline is-on' : 'mdp-btn-outline'} onClick={() => setJoined((j) => (on ? j.filter((x) => x !== g.id) : [...j, g.id]))}>
                    {on ? 'Joined' : 'Join'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <div className="mdp-grid mdp-grid--main">
        <section className="mdp-card">
          <SectionHead
            title="Discussions & ideas"
            sub="Trending on Jaago Voices this week"
            action={
              <Link to="/community" className="mdp-link">
                All discussions <ChevronRight size={14} />
              </Link>
            }
          />
          <ul className="mdp-discuss">
            {discussions.map((d) => (
              <li key={d.id}>
                <Link to={`/community?post=${d.id}`}>
                  <img src={d.avatar} alt="" loading="lazy" />
                  <div>
                    <span className="mdp-discuss__meta">
                      {d.kind} · {d.theme} · {timeAgo(d.hoursAgo)}
                    </span>
                    <strong>{d.title}</strong>
                    <small>
                      ▲ {d.upvotes} · <MessageSquare size={11} /> {d.replies} replies
                    </small>
                  </div>
                  <ChevronRight size={16} />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="mdp-card mdp-poll">
          <SectionHead title="Community poll" action={<span className="mdp-tag"><ChartBar size={13} /> Live</span>} />
          <p className="mdp-poll__q">{COMMUNITY_POLL.question}</p>
          <div className="mdp-poll__opts">
            {COMMUNITY_POLL.options.map((o) => {
              const votes = o.votes + (vote === o.id ? 1 : 0);
              const pct = Math.round((votes / total) * 100);
              return (
                <button key={o.id} className={vote === o.id ? 'is-on' : ''} disabled={Boolean(vote)} onClick={() => setVote(o.id)}>
                  <span className="mdp-poll__bar" style={{ width: vote ? `${pct}%` : 0 }} />
                  <span className="mdp-poll__label">
                    {vote === o.id && <CircleCheck size={14} />} {o.label}
                  </span>
                  {vote && <b>{pct}%</b>}
                </button>
              );
            })}
          </div>
          <small className="mdx-muted">{total} votes{vote ? ' · thanks for voting' : ''}</small>
        </section>
      </div>

      <section className="mdp-block">
        <SectionHead
          title="Volunteer teams"
          sub="Small teams get more done"
          action={
            <button className="mdp-btn-outline" onClick={() => setCreating((c) => !c)}>
              <Plus size={14} /> Create team
            </button>
          }
        />
        {creating && (
          <div className="mdp-card mdp-create">
            <div className="mdx-fields">
              <label>
                <span>Team name</span>
                <input value={teamName} maxLength={40} onChange={(e) => setTeamName(e.target.value)} placeholder="e.g. Weekend Readers" autoFocus />
              </label>
              <label>
                <span>Cause</span>
                <select value={teamCause} onChange={(e) => setTeamCause(e.target.value)}>
                  {['Education', 'Environment', 'Health', 'Village Development', 'Women Empowerment', 'De-Addiction'].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="mdp-form-foot">
              <button className="mdp-link mdp-link--muted" onClick={() => setCreating(false)}>
                Cancel
              </button>
              <button className="mdx-btn" disabled={teamName.trim().length < 3} onClick={createTeam}>
                Create team
              </button>
            </div>
          </div>
        )}
        <div className="mdp-teams">
          {teams.map((t) => {
            const inTeam = t.lead === 'You' || Boolean(ctx.hasActivity(t.id));
            const members = t.members + (inTeam && t.lead !== 'You' ? 1 : 0);
            const full = members >= t.max;
            return (
              <article key={t.id} className="mdp-team">
                <div>
                  <h3>{t.name}</h3>
                  <small>
                    {t.cause} · Lead: {t.lead}
                  </small>
                </div>
                <div className="mdp-team__slots" aria-label={`${members} of ${t.max} members`}>
                  {Array.from({ length: t.max }, (_, k) => (
                    <span key={k} className={k < members ? 'is-filled' : ''} />
                  ))}
                </div>
                <button
                  className={inTeam ? 'mdp-btn-outline is-on' : 'mdp-btn-outline'}
                  disabled={t.lead === 'You' || (full && !inTeam)}
                  onClick={() => {
                    if (inTeam) ctx.removeActivity(t.id);
                    else {
                      ctx.addActivity({ refId: t.id, kind: 'team', title: `Member of “${t.name}”`, when: 'Ongoing', status: 'upcoming' });
                      ctx.notify('Joined team', t.name);
                    }
                  }}
                >
                  {t.lead === 'You' ? 'Your team' : inTeam ? 'Joined' : full ? 'Full' : 'Join'}
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <section className="mdp-block">
        <SectionHead title="Member stories" sub="Real people, verified impact" />
        <div className="mdp-stories">
          {MEMBER_STORIES.map((s) => (
            <figure key={s.id} className="mdp-story">
              <Quote size={22} className="mdp-story__mark" />
              <blockquote>{s.quote}</blockquote>
              <figcaption>
                <img src={s.avatar} alt="" loading="lazy" />
                <div>
                  <strong>{s.name}</strong>
                  <small>{s.role}</small>
                </div>
                <span className="mdp-tag">{s.stat}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
    </div>
  );
}
