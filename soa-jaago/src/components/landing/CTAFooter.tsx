import { Link } from 'react-router-dom';
import { Mail, Phone, MapPin } from 'lucide-react';
import './CTAFooter.css';

export default function CTAFooter() {
  return (
    <>
      {/* CTA Banner */}
      <section className="cta-banner">
        <div className="container cta-banner__inner">
          <h2>Join <span>800+</span> JAAGO volunteers and make a real difference in people's lives.</h2>
          <Link to="/login" className="btn btn-primary btn-lg">Join JAAGO Now →</Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="site-footer">
        <div className="container">
          <div className="footer-grid">
            <div className="footer-brand">
              <div className="footer-logo">
                <img src="/images/jaago-logo.jpg" alt="Jaago" className="footer-logo-img" />
                <div>
                  <span className="footer-logo-text">Jaago</span>
                  <span className="footer-tagline">उद्धरेदात्मनात्मानम्</span>
                </div>
              </div>
              <p className="footer-desc">India's fastest-growing student-led community impact movement, empowering change through 8 pillars of social transformation.</p>
              <div className="footer-socials">
                <a href="#" aria-label="Instagram">📷</a>
                <a href="#" aria-label="LinkedIn">💼</a>
                <a href="#" aria-label="YouTube">▶️</a>
                <a href="#" aria-label="Twitter">🐦</a>
                <a href="#" aria-label="Facebook">📘</a>
              </div>
            </div>

            <div className="footer-col">
              <h4>Quick Links</h4>
              <Link to="/">Home</Link>
              <Link to="/community">Community</Link>
              <Link to="/about">About JAAGO</Link>
              <Link to="/events">Events</Link>
              <Link to="/login">Contact Us</Link>
            </div>

            <div className="footer-col">
              <h4>Our Pillars</h4>
              <span>Self-Refinement</span>
              <span>Village Development</span>
              <span>Education</span>
              <span>Environment</span>
              <span>Health</span>
              <span>Deliverance from Addiction</span>
              <span>Eradication of Evil Customs</span>
              <span>Women Empowerment</span>
            </div>

            <div className="footer-col">
              <h4>Contact</h4>
              <div className="footer-contact-item"><MapPin size={14} /><span>SOA JAAGO, KIIT University Patia, Bhubaneswar, Odisha 751024</span></div>
              <div className="footer-contact-item"><Mail size={14} /><span>jaago@soa.ac.in</span></div>
              <div className="footer-contact-item"><Phone size={14} /><span>+91 674 272 5113</span></div>
            </div>
          </div>

          <div className="footer-bottom">
            <span>© 2026 SOA JAAGO. All rights reserved.</span>
            <div className="footer-bottom-links">
              <a href="#" className="footer-badge-link footer-badge-privacy" title="Privacy Policy">
                <span className="footer-badge-bg" style={{ backgroundImage: 'url(/images/footer/privacy-policy-bg.jpg)' }} />
                <span className="footer-badge-overlay" />
                <span className="footer-badge-text">Privacy Policy</span>
              </a>
              <a href="#" className="footer-badge-link footer-badge-terms" title="Terms & Conditions">
                <span className="footer-badge-bg" style={{ backgroundImage: 'url(/images/footer/terms-of-use-bg.jpg)' }} />
                <span className="footer-badge-overlay" />
                <span className="footer-badge-text">Terms & Conditions</span>
              </a>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
