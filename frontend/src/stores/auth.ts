import { create } from 'zustand';
import { api, loadTokens, saveTokens } from '../api/client';

export interface OrgView {
  id: string; name: string; slug: string; industry: string; country?: string; currency: string; timezone: string;
  settings?: Record<string, unknown>; defaultProfitMarginPct: number | string; preferredUom?: string; onboardingStep: string;
  onboardingCompleted: boolean; isDemo: boolean; logoKey?: string; employeeCount?: string; monthlyOrderVolume?: string;
  erpSoftware?: string; accountingSoftware?: string; approvalHierarchy?: string;
}
export interface MembershipView { organizationId: string; organizationName: string; role: string; isOwner: boolean; departmentId?: string | null; status: string }

export interface CurrentUser {
  id: string; email: string; name: string; jobTitle?: string; role: string; organizationId?: string | null;
  organizationName?: string; permissions: string[]; emailVerified: boolean; mfaEnabled: boolean; mustChangePassword: boolean;
  isPlatformAdmin: boolean; organization?: OrgView | null; memberships: MembershipView[];
}

interface AuthState {
  user: CurrentUser | null;
  initialized: boolean;
  loading: boolean;
  init: () => Promise<void>;
  login: (email: string, password: string, mfaCode?: string, mfaToken?: string) => Promise<{ mfaRequired: boolean; mfaToken?: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  switchOrganization: (organizationId: string) => Promise<void>;
  register: (payload: Record<string, string>) => Promise<'pending' | 'ready'>;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  initialized: false,
  loading: false,

  init: async () => {
    if (!loadTokens()) { set({ initialized: true }); return; }
    try {
      const { data } = await api.get<CurrentUser>('/auth/me');
      set({ user: data, initialized: true });
    } catch { set({ user: null, initialized: true }); }
  },

  login: async (email, password, mfaCode, mfaToken) => {
    set({ loading: true });
    try {
      const { data } = await api.post<{ mfaRequired: boolean; mfaToken?: string; auth?: { accessToken: string; refreshToken: string; user: CurrentUser } }>('/auth/login', { email, password, mfaCode, mfaToken });
      if (data.mfaRequired) { set({ loading: false }); return { mfaRequired: true, mfaToken: data.mfaToken }; }
      if (!data.auth) throw new Error('Login failed');
      saveTokens({ accessToken: data.auth.accessToken, refreshToken: data.auth.refreshToken });
      set({ user: data.auth.user, loading: false });
      return { mfaRequired: false };
    } catch (e) { set({ loading: false }); throw e; }
  },

  register: async (payload) => {
    const { data } = await api.post<{ accessToken: string; refreshToken: string; user: CurrentUser } | { verificationRequired: true }>('/auth/register', payload);
    if ('verificationRequired' in data) return 'pending' as const;
    saveTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    set({ user: data.user });
    return 'ready' as const;
  },

  logout: async () => {
    const tokens = loadTokens();
    if (tokens) await api.post('/auth/logout', { refreshToken: tokens.refreshToken }).catch(() => undefined);
    saveTokens(null);
    set({ user: null });
  },

  refreshUser: async () => {
    const { data } = await api.get<CurrentUser>('/auth/me');
    set({ user: data });
  },

  switchOrganization: async (organizationId) => {
    const { data } = await api.post<{ accessToken: string; refreshToken: string; user: CurrentUser }>('/auth/switch-organization', { organizationId });
    saveTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    set({ user: data.user });
  },
}));

/** Client-side permission check (server RBAC remains authoritative). */
export function can(perms: string[] | undefined, perm: string): boolean {
  return Boolean(perms?.includes('*') || perms?.includes(perm));
}
export const isAdmin = (u: CurrentUser | null) => Boolean(u && (u.permissions?.includes('*') || u.role === 'OWNER' || u.role === 'ADMIN'));
