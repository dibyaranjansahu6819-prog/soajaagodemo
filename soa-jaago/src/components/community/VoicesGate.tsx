import { useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ShieldCheck, ShieldAlert, X, Check, Circle, UserRoundCheck, QrCode, Flag, Lock } from 'lucide-react';
import { MIN_OFFLINE_ACTIVITIES, REPORT_REASONS, type CommunityAccess } from '../../member/communityAccess';
import type { MemberProfile } from '../../member/memberAuth';

/**
 * Renders a Voices dialog on <body>. Inside the member dashboard the page sits in an animated
 * container, which would trap a position:fixed overlay mid-page; on <body> it always centres on
 * the screen. The wrapper re-supplies the Voices theme variables.
 */
export function VoicesPortal({ children }: { children: ReactNode }) {
  return createPortal(<div className="nb-voices nb-portal">{children}</div>, document.body);
}

/** Shown the first time a member opens Jaago Voices — three boxes to tick before taking part. */
export function VoicesDisclaimer({ onAccept, onClose }: { onAccept: () => void; onClose: () => void }) {
  const [rules, setRules] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [tracking, setTracking] = useState(false);
  const ok = rules && privacy && tracking;
  return (
    <VoicesPortal>
    <div className="nb-modal" role="dialog" aria-modal="true" aria-labelledby="vg-disc-title">
      <div className="nb-modal__card vg-disc">
        <header className="nb-modal__head">
          <h3 id="vg-disc-title">
            <ShieldAlert size={20} /> BEFORE YOU JOIN THE DISCUSSION
          </h3>
          <button type="button" onClick={onClose} aria-label="Read only for now">
            <X size={20} strokeWidth={3} />
          </button>
        </header>
        <div className="nb-modal__body">
          <p className="vg-disc__warn">
            <b>Any harmful activity will be penalised.</b> Every post, reply, report and vouch is logged with your JAAGO ID, so we
            always know who wrote what — and who vouched for them.
          </p>
          <ul className="vg-disc__list">
            <li>Jaago Voices is for SOA JAAGO club members: open discussion on topics and events. Visitors can read only.</li>
            <li>
              To post or reply you need a valid <b>SOA registration number</b>, a <b>phone number</b> and a <b>profile photo</b>.
            </li>
            <li>
              You need at least <b>{MIN_OFFLINE_ACTIVITIES} offline JAAGO activities</b> (two of the same kind count). The organiser scans
              the QR on your profile at the venue — it takes a few minutes and the activity shows on your profile.
            </li>
            <li>
              A <b>trusted member must vouch for you</b>. Only trusted members can vouch, so the chain always leads back to the core team.
            </li>
            <li>Daily limits: 3 posts and 20 replies. Posts and replies can be reported; the most-reported go to admins first.</li>
          </ul>
          <label className="vg-check">
            <input type="checkbox" checked={rules} onChange={(e) => setRules(e.target.checked)} />
            <span>I have read the Community Guidelines and accept that harmful activity can be penalised.</span>
          </label>
          <label className="vg-check">
            <input type="checkbox" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} />
            <span>I agree to the JAAGO Voices Privacy Policy below.</span>
          </label>
          <details className="vg-privacy">
            <summary>Read the privacy policy</summary>
            <ul>
              <li>Your registration number, phone number and vouch record are seen only by JAAGO admins — never shown on posts.</li>
              <li>Posts and replies show your name, photo and college. Reports are anonymous to the author.</li>
              <li>Records of posts, replies, reports and vouches are kept for safety reviews and removed on request when you leave the club, unless an investigation is open.</li>
              <li>We never sell or share your data outside SOA JAAGO.</li>
            </ul>
          </details>
          <label className="vg-check">
            <input type="checkbox" checked={tracking} onChange={(e) => setTracking(e.target.checked)} />
            <span>I understand my posts, replies and vouches are recorded against my JAAGO ID.</span>
          </label>
        </div>
        <footer className="nb-modal__foot">
          <button type="button" className="nb-btn nb-btn--ghost" onClick={onClose}>
            Just read for now
          </button>
          <button type="button" className="nb-btn nb-btn--blue" disabled={!ok} onClick={onAccept}>
            <ShieldCheck size={16} /> I agree
          </button>
        </footer>
      </div>
    </div>
    </VoicesPortal>
  );
}

const Step = ({ done, children }: { done: boolean; children: React.ReactNode }) => (
  <li className={done ? 'is-done' : ''}>
    {done ? <Check size={15} strokeWidth={3} /> : <Circle size={15} />}
    <span>{children}</span>
  </li>
);

/** The member's standing in Voices: what's left before they can post, or today's limits once trusted. */
export function VoicesAccessPanel({
  access,
  profile,
  postsLeft,
  repliesLeft,
  onOpenDisclaimer,
  onOpenProfile,
  onDemoVouch,
}: {
  access: CommunityAccess;
  profile: MemberProfile | null;
  postsLeft: number;
  repliesLeft: number;
  onOpenDisclaimer: () => void;
  onOpenProfile?: () => void;
  onDemoVouch: () => void;
}) {
  if (access.level === 'visitor') return null;

  if (access.level === 'trusted') {
    return (
      <section className="vg-panel is-trusted" aria-label="Your Voices access">
        <UserRoundCheck size={20} />
        <p>
          <b>Trusted member{access.isAdmin ? ' · admin' : ''}</b> · vouched by {access.trust?.voucherName}
        </p>
        <span className="vg-quota">
          {postsLeft}/{access.limits.posts} posts · {repliesLeft}/{access.limits.replies} replies left today
        </span>
      </section>
    );
  }

  if (access.level === 'not-soa') {
    return (
      <section className="vg-panel" aria-label="Your Voices access">
        <Lock size={20} />
        <p>
          <b>Read-only.</b> Posting and replying are open to SOA students in the JAAGO club. You can still read and report.
        </p>
      </section>
    );
  }

  const disclaimerDone = access.level !== 'needs-disclaimer';
  const profileDone = access.missing.length === 0;
  const activitiesDone = access.activities >= MIN_OFFLINE_ACTIVITIES;
  const vouched = Boolean(access.trust);
  return (
    <section className="vg-panel is-pending" aria-label="Unlock posting">
      <header>
        <Lock size={18} />
        <div>
          <b>Unlock posting & replies</b>
          <small>You can read and report right away. These steps let you take part.</small>
        </div>
      </header>
      <ol className="vg-steps">
        <Step done={disclaimerDone}>
          Accept the community disclaimer{' '}
          {!disclaimerDone && (
            <button type="button" className="vg-link" onClick={onOpenDisclaimer}>
              Read it
            </button>
          )}
        </Step>
        <Step done={profileDone}>
          {profileDone ? 'SOA registration number, phone and photo on your profile' : `Add to your profile: ${access.missing.join(', ')}`}{' '}
          {!profileDone && onOpenProfile && (
            <button type="button" className="vg-link" onClick={onOpenProfile}>
              Open profile
            </button>
          )}
        </Step>
        <Step done={activitiesDone}>
          <QrCode size={13} /> {Math.min(access.activities, MIN_OFFLINE_ACTIVITIES)} of {MIN_OFFLINE_ACTIVITIES} offline activities — QR-verified by the organiser
        </Step>
        <Step done={vouched}>
          {vouched ? (
            `Vouched by ${access.trust?.voucherName}`
          ) : (
            <>
              A trusted member vouches for you — show them your JAAGO ID <b>{profile?.jaagoId}</b>{' '}
              <button type="button" className="vg-link" onClick={onDemoVouch} title="Demo only — in the live app a trusted member does this from their profile">
                Demo: simulate a vouch
              </button>
            </>
          )}
        </Step>
      </ol>
    </section>
  );
}

export interface ReportTarget {
  type: 'post' | 'reply';
  targetId: string;
  excerpt: string;
  author: string;
}

/** Pick a reason, then the post or reply goes to the admin review queue. */
export function ReportDialog({ target, onSubmit, onClose }: { target: ReportTarget; onSubmit: (reason: string) => void; onClose: () => void }) {
  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);
  return (
    <VoicesPortal>
    <div className="nb-modal" role="dialog" aria-modal="true" aria-labelledby="vg-rep-title" onClick={onClose}>
      <div className="nb-modal__card vg-report" onClick={(e) => e.stopPropagation()}>
        <header className="nb-modal__head">
          <h3 id="vg-rep-title">
            <Flag size={18} /> REPORT THIS {target.type === 'post' ? 'POST' : 'REPLY'}
          </h3>
          <button type="button" onClick={onClose} aria-label="Close">
            <X size={20} strokeWidth={3} />
          </button>
        </header>
        <div className="nb-modal__body">
          <blockquote className="vg-report__quote">
            “{target.excerpt.slice(0, 140)}
            {target.excerpt.length > 140 ? '…' : ''}” — {target.author}
          </blockquote>
          <fieldset className="vg-report__reasons">
            <legend>What's wrong with it?</legend>
            {REPORT_REASONS.map((r) => (
              <label key={r} className="vg-check">
                <input type="radio" name="vg-reason" checked={reason === r} onChange={() => setReason(r)} />
                <span>{r}</span>
              </label>
            ))}
          </fieldset>
          <p className="nb-hint">Reports go to the admin review queue; the most-reported items are reviewed first. The author isn't told who reported them.</p>
        </div>
        <footer className="nb-modal__foot">
          <button type="button" className="nb-btn nb-btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="nb-btn nb-btn--blue" onClick={() => onSubmit(reason)}>
            <Flag size={15} /> Send report
          </button>
        </footer>
      </div>
    </div>
    </VoicesPortal>
  );
}
