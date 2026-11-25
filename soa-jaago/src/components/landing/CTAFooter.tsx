import { Link } from 'react-router-dom';
import { ArrowUp, ArrowRight, Mail, Phone, MapPin } from 'lucide-react';
import GoldButton from '../ui/GoldButton';
import { useStats } from '../../lib/publicData';
import './CTAFooter.css';

interface FooterLink {
  label: string;
  href?: string;
}

const FOOTER_COLUMNS: { title: string; links: FooterLink[] }[] = [
  {
    title: 'Explore',
    links: [
      { label: 'Missions', href: '/events' },
      { label: 'About', href: '/about' },
      { label: 'Community', href: '/community' },
      { label: 'Donate', href: '/donate' },
    ],
  },
  {
    title: 'Get Involved',
    links: [
      { label: 'Join JAAGO', href: '/login' },
      { label: 'Why JAAGO?', href: '/why-jaago' },
      { label: 'Gallery', href: '/gallery' },
      { label: 'Legends', href: '/legends' },
    ],
  },
  {
    title: 'Our Pillars',
    links: [{ label: 'Education' }, { label: 'Environment' }, { label: 'Health' }, { label: 'Village Development' }],
  },
];

const SOCIALS = ['Instagram', 'LinkedIn', 'YouTube'];

function FooterLinkItem({ link }: { link: FooterLink }) {
  if (!link.href) return <span className="jf-link is-static">{link.label}</span>;
  if (link.href.startsWith('/')) {
    return (
      <Link to={link.href} className="jf-link">
        {link.label}
      </Link>
    );
  }
  return (
    <a href={link.href} className="jf-link">
      {link.label}
    </a>
  );
}

export default function CTAFooter() {
  const { data: stats } = useStats();
  const activeVolunteers = stats.activeVolunteers;
  // Eased scroll to the top: quick start, gentle landing, ~0.6–1.2 s depending on distance.
  const toTop = () => {
    const start = window.scrollY;
    if (start <= 0) return;
    const duration = Math.min(1200, Math.max(600, start / 6));
    const html = document.documentElement;
    const prevBehavior = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    const t0 = performance.now();
    const ease = (t: number) => 1 - Math.pow(1 - t, 4);
    const cancel = () => {
      done = true;
    };
    let done = false;
    window.addEventListener('wheel', cancel, { once: true, passive: true });
    window.addEventListener('touchstart', cancel, { once: true, passive: true });
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      if (!done) window.scrollTo(0, Math.round(start * (1 - ease(t))));
      if (t < 1 && !done) requestAnimationFrame(step);
      else {
        html.style.scrollBehavior = prevBehavior;
        window.removeEventListener('wheel', cancel);
        window.removeEventListener('touchstart', cancel);
      }
    };
    requestAnimationFrame(step);
  };

  return (
    <>
      {/* CTA Banner */}
      <section className="cta-banner">
        <div className="container cta-banner__inner">
          <h2>Join <span>{activeVolunteers > 0 ? `${activeVolunteers.toLocaleString('en-IN')}+` : 'our'}</span> JAAGO volunteers and make a real difference in people's lives.</h2>
          <GoldButton to="/login" icon={<ArrowRight size={17} />}>Join JAAGO now</GoldButton>
        </div>
      </section>

      {/* Footer — unity rally photo backdrop */}
      <footer className="jf">
        <div className="jf-inner">
          <div className="jf-top">
            <div className="jf-brand">
              <div className="jf-logo">
                <img loading="lazy" decoding="async" src="/images/jaago-logo.png" alt="" />
                <div>
                  <strong>SOA JAAGO</strong>
                  <span>उद्धरेदात्मनात्मानम्</span>
                </div>
              </div>
              <p>India's student-led community impact movement, empowering change through 8 pillars of social transformation.</p>
              <ul className="jf-contact">
                <li>
                  <Mail size={14} /> <a href="mailto:jaago@soa.ac.in">jaago@soa.ac.in</a>
                </li>
                <li>
                  <Phone size={14} /> <a href="tel:+916742725113">+91 674 272 5113</a>
                </li>
                <li>
                  <MapPin size={14} /> Bhubaneswar, Odisha
                </li>
              </ul>
            </div>

            <nav className="jf-cols" aria-label="Footer">
              {FOOTER_COLUMNS.map((col) => (
                <div key={col.title}>
                  <h3>{col.title}</h3>
                  <ul>
                    {col.links.map((l) => (
                      <li key={l.label}>
                        <FooterLinkItem link={l} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          </div>

          <div className="jf-cta">
            <p className="jf-tagline">Together, We Create Change.</p>
          </div>

          <div className="jf-bar">
            <p>© 2026 SOA JAAGO. All rights reserved.</p>
            <ul className="jf-inline">
              <li>
                <a href="#" className="jf-link">Privacy Policy</a>
              </li>
              <li>
                <a href="#" className="jf-link">Terms &amp; Conditions</a>
              </li>
            </ul>
            <ul className="jf-inline jf-socials">
              {SOCIALS.map((s) => (
                <li key={s}>
                  <a href="#" className="jf-link">{s}</a>
                </li>
              ))}
            </ul>
          </div>

          <div className="jf-totop-wrap">
            <GoldButton onClick={toTop} icon={<ArrowUp size={17} />}>
              Back to top
            </GoldButton>
          </div>
        </div>
      </footer>
    </>
  );
}
