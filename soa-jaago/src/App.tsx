import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import OnboardingPage from './pages/OnboardingPage';
import MemberDashboard from './pages/MemberDashboard';
import EventsPage from './pages/EventsPage';
import EventDetailPage from './pages/EventDetailPage';
import CommunityPage from './pages/CommunityPage';
import AboutPage from './pages/AboutPage';
import WhyJaagoPage from './pages/WhyJaagoPage';
import VideosPage from './pages/VideosPage';
import GalleryPage from './pages/GalleryPage';
import LegendsPage from './pages/LegendsPage';
import './styles/globals.css';

/** Every new page opens at the top (the router otherwise keeps the old scroll position)
 *  and with the site navbar visible again (Jaago Voices hides it while you scroll its feed). */
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.body.classList.remove('nb-chrome-hidden');
    if (!window.location.hash) window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/dashboard" element={<MemberDashboard />} />
          <Route path="/dashboard/*" element={<MemberDashboard />} />
          {/* Members only on the public site. Admins use the separate admin portal
              (npm run dev:admin → http://localhost:5174). Faculty/org dashboard removed. */}
          <Route path="/admin/*" element={<Navigate to="/" replace />} />
          <Route path="/local-admin/*" element={<Navigate to="/" replace />} />
          <Route path="/faculty/*" element={<Navigate to="/" replace />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/events/:id" element={<EventDetailPage />} />
          <Route path="/missions" element={<EventsPage />} />
          <Route path="/donate" element={<LandingPage />} />
          <Route path="/community" element={<CommunityPage />} />
          {/* Our Story and Why JAAGO? are separate pages */}
          <Route path="/about" element={<AboutPage />} />
          <Route path="/why-jaago" element={<WhyJaagoPage />} />
          <Route path="/legends" element={<LegendsPage />} />
          <Route path="/gallery" element={<GalleryPage />} />
          <Route path="/videos" element={<VideosPage />} />
        </Routes>
        <div className="demo-banner">🔬 Demo Mode</div>
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
