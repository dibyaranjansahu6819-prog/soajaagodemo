// SOA JAAGO — admin portal app (separate entry: admin/index.html).
// Dev: `npm run dev:admin` → http://localhost:5174
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AppProvider } from '../context/AppContext';
import AdminLogin from './AdminLogin';
import AdminDashboard from '../pages/AdminDashboard';
import LocalAdminDashboard from '../pages/LocalAdminDashboard';
import { getAdminSession, homeFor } from './adminAuth';
import type { AdminRole } from './adminAuth';
import '../styles/globals.css';

/** Only lets a signed-in admin with the right role through; others go to the login page. */
function Guard({ role, children }: { role: AdminRole; children: ReactNode }) {
  const s = getAdminSession();
  if (!s) return <Navigate to="/login" replace />;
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
          <Route path="/admin/*" element={<Guard role="main-admin"><AdminDashboard /></Guard>} />
          <Route path="/local-admin/*" element={<Guard role="local-admin"><LocalAdminDashboard /></Guard>} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
