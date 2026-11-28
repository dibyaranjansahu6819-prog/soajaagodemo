'use client';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Phone, MapPin, ArrowRight, PenLine } from 'lucide-react';
import PublicNavbar from '../components/landing/PublicNavbar';
import { useTheme } from '../lib/theme';
import SkyShader from '../components/ui/SkyShader';
import ThemeSwitch from '../components/ui/ThemeSwitch';
import { EIGHT_PILLARS } from '../data/mockData';
import { GALLERY_ITEMS } from '../data/galleryData';
import {
  WHO_WE_ARE as DEFAULT_WHO_WE_ARE,
  ORIGIN_STORY as DEFAULT_ORIGIN_STORY,
  MILESTONES as DEFAULT_MILESTONES,
  TEAM as DEFAULT_TEAM,
  PARTNERS as DEFAULT_PARTNERS,
  CONTACT as DEFAULT_CONTACT,
  PILLAR_INFO as DEFAULT_PILLAR_INFO,
} from '../data/aboutContent';
import type { TeamGroup } from '../data/aboutContent';
import { useSiteSection, useTeam, type TeamPerson } from '../lib/publicData';
import './AboutPage.css';

/** A short line under the original group names; a group the admin names themselves has none. */
const GROUP_DESCRIPTIONS: Record<string, string> = {
  'leadership & faculty advisors': 'Faculty who guide JAAGO’s direction.',
  'core committee': 'Student leads who plan missions and approve content.',
  'media & event team': 'Posters, photography and on-ground event management.',
};

/** People the admin added (Our team), grouped by the group name they typed. Groups appear in the order their first person is listed. */
const groupTeam = (people: TeamPerson[]): TeamGroup[] => {
  const groups = new Map<string, TeamGroup>();
  for (const p of people) {
    let g = groups.get(p.group);
    if (!g) {
      g = { placeholder: false, group: p.group, description: GROUP_DESCRIPTIONS[p.group.trim().toLowerCase()] ?? '', members: [] };
      groups.set(p.group, g);
    }
    g.members.push({ name: p.name, role: p.role, photo: p.photo || undefined });
  }
  return [...groups.values()];
};

/**
 * /about — OUR STORY
 * Clean editorial page: who SOA JAAGO is. Documentary photos from the
 * submission gallery, structured sections, timeline. Unverified content is
 * rendered with a visible "Placeholder" tag (edit src/data/aboutContent.ts).
 */

const photo = (i: number) => GALLERY_ITEMS[i % GALLERY_ITEMS.length];

const HERO_WORDS = ['A', 'movement', 'that', 'awakens', 'people', 'to', 'serve.'];

const SECTIONS = [
  { id: 'story', label: 'Our Story' },
  { id: 'who', label: 'Who We Are' },
  { id: 'pillars', label: 'Eight Pillars' },
  { id: 'team', label: 'Team' },
  { id: 'journey', label: 'Journey' },
  { id: 'partners', label: 'Partners' },
  { id: 'contact', label: 'Contact' },
];

function PlaceholderTag() {
  return (
    <span className="os-ph" title="Replace in src/data/aboutContent.ts">
      <PenLine size={12} /> Placeholder — edit in aboutContent.ts
    </span>
  );
}

function SectionHead({ n, kicker, title }: { n: string; kicker: string; title: string }) {
  return (
    <header className="os-head">
      <span className="os-head__n">{n}</span>
      <div>
        <span className="os-kicker">{kicker}</span>
        <h2>{title}</h2>
      </div>
    </header>
  );
}

export default function AboutPage() {
  // the copy is edited by the admin (public/site-content/); until a section is saved the page shows its default text
  const WHO_WE_ARE = useSiteSection('about-who-we-are', DEFAULT_WHO_WE_ARE);
  const ORIGIN_STORY = useSiteSection('about-origin', DEFAULT_ORIGIN_STORY);
  const MILESTONES = useSiteSection('about-milestones', DEFAULT_MILESTONES);
  const SAVED_TEAM = useSiteSection('about-team', DEFAULT_TEAM);
  const { data: people } = useTeam(); // added in the admin → "Our team"; until someone is added the placeholder cards stay
  const TEAM = people.length ? groupTeam(people) : SAVED_TEAM;
  const PARTNERS = useSiteSection('about-partners', DEFAULT_PARTNERS);
  const CONTACT = useSiteSection('about-contact', DEFAULT_CONTACT);
  const PILLAR_INFO = useSiteSection('about-pillar-info', DEFAULT_PILLAR_INFO);
  const rootRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState('story');
  // Day (clouds) / night (stars) sky follows the site theme (next-themes); the cloud switch
  // here is just another control for that same theme — no separate Our Story setting.
  const { resolvedTheme, setTheme } = useTheme();
  const night = resolvedTheme === 'dark';
  const toggleSky = (v: boolean) => setTheme(v ? 'dark' : 'light');


  // Reading progress bar + timeline line that draws itself as you scroll
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      progressRef.current?.style.setProperty('--p', String(max > 0 ? window.scrollY / max : 0));
      const tl = timelineRef.current;
      if (tl) {
        const r = tl.getBoundingClientRect();
        const t = (window.innerHeight * 0.7 - r.top) / Math.max(1, r.height);
        tl.style.setProperty('--tl', String(Math.min(1, Math.max(0, t))));
        tl.querySelectorAll('li').forEach((li) => {
          const lr = li.getBoundingClientRect();
          li.classList.toggle('is-lit', lr.top < window.innerHeight * 0.7);
        });
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // Scroll-spy: highlight the section currently being read
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(e.target.id);
        });
      },
      { rootMargin: '-40% 0px -55% 0px' }
    );
    SECTIONS.forEach((sec) => {
      const el = document.getElementById(sec.id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);

  // New page → start at the top (router keeps the previous scroll position)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Gentle reveal for editorial blocks
  useEffect(() => {
    const els = rootRef.current?.querySelectorAll('.os-reveal');
    if (!els) return;
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.15 }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <div className={`our-story${night ? ' is-night' : ''}`} ref={rootRef}>
      <div className="os-sky" aria-hidden="true">
        <SkyShader night={night} />
      </div>
      <PublicNavbar />
      <div className="os-theme">
        <ThemeSwitch checked={night} onChange={toggleSky} />
      </div>
      <div className="os-progress" ref={progressRef} aria-hidden="true" />

      {/* Floating section indicator */}
      <nav className="os-rail" aria-label="Sections">
        {SECTIONS.map((sec) => (
          <a key={sec.id} href={`#${sec.id}`} className={active === sec.id ? 'is-active' : undefined}>
            <span className="os-rail__dot" />
            <span className="os-rail__label">{sec.label}</span>
          </a>
        ))}
      </nav>

      {/* ── Editorial hero ── */}
      <header className="os-hero">
        <div className="os-container os-hero__grid">
          <div className="os-hero__copy">
            <span className="os-kicker">Our Story · SOA JAAGO</span>
            <h1 className="os-hero__title" aria-label="A movement that awakens people to serve.">
              {HERO_WORDS.map((w, i) => (
                <span key={i} className="os-word" aria-hidden="true">
                  <span style={{ '--i': i } as React.CSSProperties}>{w === 'awakens' ? <em>{w}</em> : w}</span>
                </span>
              ))}
            </h1>
            <p className="os-lede">{WHO_WE_ARE[1]}</p>
            <nav className="os-toc" aria-label="On this page">
              {SECTIONS.map((s, i) => (
                <a key={s.id} href={`#${s.id}`} className={active === s.id ? 'is-active' : undefined}>
                  <span>{String(i + 1).padStart(2, '0')}</span> {s.label}
                </a>
              ))}
            </nav>
          </div>
          <div
            className="os-hero__collage"
            aria-hidden="true"
            onPointerMove={(e) => {
              if (e.pointerType === 'touch') return;
              const r = e.currentTarget.getBoundingClientRect();
              e.currentTarget.style.setProperty('--mx', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
              e.currentTarget.style.setProperty('--my', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
            }}
            onPointerLeave={(e) => {
              e.currentTarget.style.setProperty('--mx', '0');
              e.currentTarget.style.setProperty('--my', '0');
            }}
          >
            <figure className="os-photo os-photo--a">
              <img src={photo(6).image} alt="" />
            </figure>
            <figure className="os-photo os-photo--b">
              <img src={photo(1).image} alt="" />
            </figure>
            <figure className="os-photo os-photo--c">
              <img src={photo(2).image} alt="" />
            </figure>
            <span className="os-hero__caption">From JAAGO field missions</span>
          </div>
        </div>
      </header>

      <main className="os-container">
        {/* 01 — Our Story */}
        <section id="story" className="os-section os-story os-reveal">
          <SectionHead n="01" kicker="Origins & journey" title="Our Story" />
          <div className="os-story__grid">
            <div className={`os-prose${ORIGIN_STORY.placeholder ? ' is-placeholder' : ''}`}>
              {ORIGIN_STORY.placeholder && <PlaceholderTag />}
              {ORIGIN_STORY.paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
            <figure className="os-doc-photo">
              <img src={photo(10).image} alt={photo(10).title} loading="lazy" />
              <figcaption>{photo(10).description}</figcaption>
            </figure>
          </div>
        </section>

        {/* 02 — Who We Are */}
        <section id="who" className="os-section os-who os-reveal">
          <SectionHead n="02" kicker="Identity & purpose" title="Who We Are" />
          <div className="os-who__grid">
            <blockquote className="os-pull">
              JAAGO means <span className="os-mark">“Awaken”</span>.
            </blockquote>
            <div className="os-prose">
              {WHO_WE_ARE.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </div>
        </section>

        {/* 03 — Eight Pillars */}
        <section id="pillars" className="os-section os-reveal">
          <SectionHead n="03" kicker="Where we work" title="Our Eight Pillars" />
          <ol className="os-pillars">
            {EIGHT_PILLARS.map((p, i) => (
              <li key={p} style={{ '--pc': PILLAR_INFO[i]?.color } as React.CSSProperties}>
                <span className="os-pillars__num">{String(i + 1).padStart(2, '0')}</span>
                <span className="os-pillars__emoji" aria-hidden="true">
                  {PILLAR_INFO[i]?.emoji}
                </span>
                <h3>{p}</h3>
                <p>{PILLAR_INFO[i]?.desc}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* 04 — Team */}
        <section id="team" className="os-section os-reveal">
          <SectionHead n="04" kicker="The people behind JAAGO" title="Meet Our Team" />
          <div className="os-team">
            {TEAM.map((g) => (
              <div key={g.group} className={`os-team__group${g.placeholder ? ' is-placeholder' : ''}`}>
                <div className="os-team__head">
                  <h3>{g.group}</h3>
                  {g.description && <p>{g.description}</p>}
                  {g.placeholder && <PlaceholderTag />}
                </div>
                <div className="os-team__members">
                  {g.members.map((m, i) => (
                    <div key={`${m.name}-${i}`} className="os-member">
                      {m.photo ? (
                        <img src={m.photo} alt={m.name} />
                      ) : (
                        <span className="os-member__avatar" aria-hidden="true">
                          {m.role.charAt(0)}
                        </span>
                      )}
                      <strong>{m.name}</strong>
                      <span>{m.role}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <p className="os-team__volunteers">
              …and every volunteer who has joined a mission. <Link to="/legends">See our Legends →</Link>
            </p>
          </div>
        </section>

        {/* 05 — Journey */}
        <section id="journey" className="os-section os-reveal">
          <SectionHead n="05" kicker="Milestones" title="Our Journey" />
          {MILESTONES.some((m) => m.placeholder) && <PlaceholderTag />}
          <ol className="os-timeline" ref={timelineRef}>
            {MILESTONES.map((m, i) => (
              <li key={`${m.title}-${i}`} className={m.placeholder ? 'is-placeholder' : ''}>
                <span className="os-timeline__year">{m.year}</span>
                <div>
                  <h3>{m.title}</h3>
                  <p>{m.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* 06 — Partners */}
        <section id="partners" className="os-section os-reveal">
          <SectionHead n="06" kicker="Working together" title="Our Partners" />
          {PARTNERS.some((p) => p.placeholder) && <PlaceholderTag />}
          <div className="os-partners">
            {PARTNERS.map((p, i) => (
              <div key={`${p.name}-${i}`} className={`os-partner${p.placeholder ? ' is-placeholder' : ''}`}>
                {p.logo ? <img src={p.logo} alt={p.name} /> : <span className="os-partner__logo">Logo</span>}
                <strong>{p.name}</strong>
                <span>{p.type}</span>
              </div>
            ))}
          </div>
        </section>

        {/* 07 — Contact */}
        <section id="contact" className="os-section os-contact os-reveal">
          <SectionHead n="07" kicker="Get in touch" title="Contact Us" />
          <div className="os-contact__grid">
            <div className="os-contact__item">
              <MapPin size={20} />
              <div>
                <strong>Address</strong>
                <span>{CONTACT.address}</span>
              </div>
            </div>
            <div className="os-contact__item">
              <Mail size={20} />
              <div>
                <strong>Email</strong>
                <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
              </div>
            </div>
            <div className="os-contact__item">
              <Phone size={20} />
              <div>
                <strong>Phone</strong>
                <a href={`tel:${CONTACT.phone.replace(/\s/g, '')}`}>{CONTACT.phone}</a>
              </div>
            </div>
          </div>
          <div className="os-contact__cta">
            <p>Want to understand why we do this?</p>
            <Link to="/why-jaago" className="os-btn">
              Why JAAGO? <ArrowRight size={16} />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
