// SOA JAAGO — App Context (Demo State Management)
import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import { DEFAULT_SOS, EVENTS, APPROVAL_REQUESTS, LOCAL_ADMIN_REQUESTS, type SOSAlert, type Role, type EventItem, type ApprovalRequest } from '../data/mockData';

interface DemoUser {
  id: string;
  name: string;
  email: string;
  avatar: string;
  role: Role;
  title?: string;
  organization?: string;
  verified?: boolean;
}

interface AppState {
  // Auth
  isLoggedIn: boolean;
  currentUser: DemoUser | null;
  demoMode: boolean;
  // SOS
  sos: SOSAlert;
  // Events
  events: EventItem[];
  // Approvals
  approvals: ApprovalRequest[];
  localAdminRequests: ApprovalRequest[];
  // Exam freeze
  examFreeze: { active: boolean; resumeDate: string };
  // Language
  language: 'en' | 'hi' | 'or';
  // Sidebar
  sidebarCollapsed: boolean;
}

interface AppContextType extends AppState {
  login: (role: Role) => void;
  logout: () => void;
  setLanguage: (lang: 'en' | 'hi' | 'or') => void;
  toggleSOS: () => void;
  activateSOS: (type: string, message: string) => void;
  toggleSidebar: () => void;
  approveRequest: (id: string) => void;
  rejectRequest: (id: string) => void;
  setEventLive: (id: string) => void;
}

const AppContext = createContext<AppContextType | null>(null);

const DEMO_USERS: Record<Role, DemoUser> = {
  'member': { id: 'm1', name: 'Rohan', email: 'rohan@soa.ac.in', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&h=150&fit=crop&crop=face', role: 'member', title: 'Local Volunteer' },
  'teacher': { id: 't1', name: 'Dr. Meena', email: 'meena@soa.ac.in', avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&h=150&fit=crop&crop=face', role: 'teacher', title: 'Faculty Advisor - SOA', organization: 'SOA ITER', verified: true },
  'main-admin': { id: 'a1', name: 'Riya Sharma', email: 'riya@soa.ac.in', avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&h=150&fit=crop&crop=face', role: 'main-admin', title: 'Core Committee Lead' },
  'local-admin': { id: 'la1', name: 'Rohan', email: 'rohan.la@soa.ac.in', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&h=150&fit=crop&crop=face', role: 'local-admin', title: 'Event Manager' },
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>({
    isLoggedIn: false,
    currentUser: null,
    demoMode: true,
    sos: DEFAULT_SOS,
    events: EVENTS,
    approvals: APPROVAL_REQUESTS,
    localAdminRequests: LOCAL_ADMIN_REQUESTS,
    examFreeze: { active: true, resumeDate: '15 Nov 2027' },
    language: 'en',
    sidebarCollapsed: false,
  });

  const login = useCallback((role: Role) => {
    setState(prev => ({ ...prev, isLoggedIn: true, currentUser: DEMO_USERS[role] }));
  }, []);

  const logout = useCallback(() => {
    setState(prev => ({ ...prev, isLoggedIn: false, currentUser: null }));
  }, []);

  const setLanguage = useCallback((lang: 'en' | 'hi' | 'or') => {
    setState(prev => ({ ...prev, language: lang }));
  }, []);

  const toggleSOS = useCallback(() => {
    setState(prev => ({ ...prev, sos: { ...prev.sos, active: !prev.sos.active } }));
  }, []);

  const activateSOS = useCallback((type: string, message: string) => {
    setState(prev => ({ ...prev, sos: { ...prev.sos, active: true, type, message } }));
  }, []);

  const toggleSidebar = useCallback(() => {
    setState(prev => ({ ...prev, sidebarCollapsed: !prev.sidebarCollapsed }));
  }, []);

  const approveRequest = useCallback((id: string) => {
    setState(prev => ({
      ...prev,
      approvals: prev.approvals.map(a => a.id === id ? { ...a, status: 'APPROVED' as const } : a),
      localAdminRequests: prev.localAdminRequests.map(a => a.id === id ? { ...a, status: 'APPROVED' as const } : a),
    }));
  }, []);

  const rejectRequest = useCallback((id: string) => {
    setState(prev => ({
      ...prev,
      approvals: prev.approvals.map(a => a.id === id ? { ...a, status: 'REJECTED' as const } : a),
      localAdminRequests: prev.localAdminRequests.map(a => a.id === id ? { ...a, status: 'REJECTED' as const } : a),
    }));
  }, []);

  const setEventLive = useCallback((id: string) => {
    setState(prev => ({
      ...prev,
      events: prev.events.map(e => ({ ...e, status: e.id === id ? 'LIVE' as const : (e.status === 'LIVE' ? 'UPCOMING' as const : e.status) })),
    }));
  }, []);

  return (
    <AppContext.Provider value={{ ...state, login, logout, setLanguage, toggleSOS, activateSOS, toggleSidebar, approveRequest, rejectRequest, setEventLive }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
