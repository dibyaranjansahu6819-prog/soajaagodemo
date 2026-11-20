// /admin — admins use the separate admin portal, so the member site sends them home (as the SPA did).
// Production also redirects /admin/*, /local-admin/* and /faculty/* in public/_redirects.
import { Navigate } from '../../src/lib/router-compat';

export default function Page() {
  return <Navigate to="/" replace />;
}
