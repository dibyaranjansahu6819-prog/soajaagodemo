import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import OnboardingPage from './pages/OnboardingPage';
import MemberDashboard from './pages/MemberDashboard';
import AdminDashboard from './pages/AdminDashboard';
import LocalAdminDashboard from './pages/LocalAdminDashboard';
import FacultyDashboard from './pages/FacultyDashboard';
import EventsPage from './pages/EventsPage';
import EventDetailPage from './pages/EventDetailPage';
import CommunityPage from './pages/CommunityPage';
import AboutPage from './pages/AboutPage';
import WhyJaagoPage from './pages/WhyJaagoPage';
import GalleryPage from './pages/GalleryPage';
import LegendsPage from './pages/LegendsPage';
import './styles/globals.css';

function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/dashboard" element={<MemberDashboard />} />
          <Route path="/dashboard/*" element={<MemberDashboard />} />
          <Route path="/admin/*" element={<AdminDashboard />} />
          <Route path="/local-admin/*" element={<LocalAdminDashboard />} />
          <Route path="/faculty/*" element={<FacultyDashboard />} />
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
        </Routes>
        <div className="demo-banner">🔬 Demo Mode</div>
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
