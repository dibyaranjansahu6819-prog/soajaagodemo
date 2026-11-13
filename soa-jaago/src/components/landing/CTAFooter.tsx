import { Link, useNavigate } from 'react-router-dom';
import DoodleCrewFooter from '../ui/doodle-crew-footer';
import type { FooterColumn } from '../ui/doodle-crew-footer';
import './CTAFooter.css';

const FOOTER_COLUMNS: FooterColumn[] = [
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
  {
    title: 'Contact',
    links: [
      { label: 'jaago@soa.ac.in', href: 'mailto:jaago@soa.ac.in' },
      { label: '+91 674 272 5113', href: 'tel:+916742725113' },
      { label: 'Bhubaneswar, Odisha' },
    ],
  },
];

export default function CTAFooter() {
  const navigate = useNavigate();
  return (
    <>
      {/* CTA Banner */}
      <section className="cta-banner">
        <div className="container cta-banner__inner">
          <h2>Join <span>800+</span> JAAGO volunteers and make a real difference in people's lives.</h2>
          <Link to="/login" className="btn btn-primary btn-lg">Join JAAGO Now →</Link>
        </div>
      </section>

      {/* Footer — hand-drawn JAAGO crew */}
      <DoodleCrewFooter
        wordmark="JAAGO"
        brand="SOA JAAGO"
        logoSrc="/images/jaago-logo.png"
        blurb="India's student-led community impact movement, empowering change through 8 pillars of social transformation."
        tagline="Together, We Create Change."
        columns={FOOTER_COLUMNS}
        actions={[
          { label: 'Explore Missions', href: '/events', icon: 'leaf', variant: 'outline' },
          { label: 'Join JAAGO', href: '/login', icon: 'heart', variant: 'solid' },
        ]}
        doodles={['heart', 'star', 'leaf', 'heart', 'star', 'leaf', 'sparkle', 'heart']}
        palette={{ background: '#ffffff', ink: '#0f172a', accent: '#f97316' }}
        copyright="© 2026 SOA JAAGO. All rights reserved."
        legal={[
          { label: 'Privacy Policy', href: '#' },
          { label: 'Terms & Conditions', href: '#' },
        ]}
        socials={[
          { label: 'Instagram', href: '#' },
          { label: 'LinkedIn', href: '#' },
          { label: 'YouTube', href: '#' },
        ]}
        onNavigate={(href) => navigate(href)}
      />
    </>
  );
}
