// SOA JAAGO — admin portal app (separate entry: admin/index.html).
// Dev: `npm run dev:admin` → http://localhost:5174
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { AppProvider } from '../context/AppContext';
import AdminLogin from './AdminLogin';
import CancelEmailChange from './CancelEmailChange';
import AdminDashboard from '../pages/AdminDashboard';
import LocalAdminDashboard from '../pages/LocalAdminDashboard';
import { getAdminSession, endAdminSession, homeFor } from './adminAuth';
import { restoreAdmin } from './adminApi';
import type { AdminRole } from './adminAuth';
import '../styles/globals.css';

/** Only lets a signed-in admin with the right role through; others go to the login page. */
function Guard({ role, children }: { role: AdminRole; children: ReactNode }) {
  const s = getAdminSession();
  // the API session lives in memory: after a page refresh it is picked up again from the admin refresh cookie
  const [api, setApi] = useState<'checking' | 'ok' | 'none'>('checking');
  useEffect(() => {
    let alive = true;
    void restoreAdmin().then((ok) => alive && setApi(ok ? 'ok' : 'none'));
    return () => {
      alive = false;
    };
  }, []);
  if (!s) return <Navigate to="/login" replace />;
  if (api === 'checking') return <p style={{ padding: 40, textAlign: 'center' }}>Loading…</p>;
  if (api === 'none') {
    endAdminSession(); // the demo session without a live API session is of no use: sign in again
    return <Navigate to="/login" replace />;
  }
  if (s.role !== role) return <Navigate to={homeFor(s)} replace />;
  return <>{children}</>;
}

export default function AdminApp() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<AdminLogin />} />
          <Route path="/cancel-email-change" element={<CancelEmailChange />} />
          <Route path="/admin/*" element={<Guard role="main-admin"><AdminDashboard /></Guard>} />
          <Route path="/local-admin/*" element={<Guard role="local-admin"><LocalAdminDashboard /></Guard>} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
