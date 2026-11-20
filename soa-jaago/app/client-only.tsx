'use client';
// Member-only routes (dashboard, login, onboarding) render in the browser only: their content
// comes from the member's own browser storage (demo session/profile), so there is nothing useful
// to pre-render and rendering on the server would only cause hydration mismatches. Each one is a
// separate chunk, loaded only when the route is opened, with a skeleton while it loads.
import dynamic from 'next/dynamic';
import RouteSkeleton from './route-skeleton';

const loading = () => <RouteSkeleton />;

export const MemberDashboardClient = dynamic(() => import('../src/pages/MemberDashboard'), { ssr: false, loading });
export const LoginClient = dynamic(() => import('../src/pages/LoginPage'), { ssr: false, loading });
export const OnboardingClient = dynamic(() => import('../src/pages/OnboardingPage'), { ssr: false, loading });
