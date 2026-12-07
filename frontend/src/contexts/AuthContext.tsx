import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type {
  AvailabilityStatus,
  OrganizationInvitation,
  OrganizationMember,
  Profile,
} from '@/types';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  memberships: OrganizationMember[];
  activeMembership: OrganizationMember | null;
  pendingInvitations: OrganizationInvitation[];
  loading: boolean;
  setActiveOrgId: (orgId: string) => void;
  refreshAuthData: () => Promise<OrganizationMember[]>;
  updateAvailability: (status: AvailabilityStatus) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const ACTIVE_ORG_STORAGE_KEY = 'samparkx_active_org_id';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [memberships, setMemberships] = useState<OrganizationMember[]>([]);
  const [pendingInvitations, setPendingInvitations] = useState<OrganizationInvitation[]>([]);
  const [activeOrgId, setActiveOrgIdState] = useState<string | null>(() =>
    localStorage.getItem(ACTIVE_ORG_STORAGE_KEY)
  );
  const [loading, setLoading] = useState(true);

  const loadUserData = useCallback(async (currentUser: User | null): Promise<OrganizationMember[]> => {
    if (!currentUser) {
      setProfile(null);
      setMemberships([]);
      setPendingInvitations([]);
      setLoading(false);
      return [];
    }

    try {
      const [profileRes, memberRes, inviteRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', currentUser.id).maybeSingle(),
        supabase
          .from('organization_members')
          .select('*, organizations(*)')
          .eq('user_id', currentUser.id)
          .eq('status', 'ACTIVE')
          .order('joined_at', { ascending: true }),
        supabase
          .from('organization_invitations')
          .select('*, organizations(*)')
          .eq('status', 'PENDING')
          .ilike('email', currentUser.email ?? ''),
      ]);

      if (profileRes.error) {
        console.error('Profile fetch error:', profileRes.error);
      }
      if (memberRes.error) {
        console.error('Memberships fetch error:', memberRes.error);
        throw new Error(
          `[${memberRes.error.code ?? 'SUPABASE_ERROR'}] ${memberRes.error.message}`
        );
      }
      if (inviteRes.error) {
        console.error('Invitations fetch error:', inviteRes.error);
      }

      setProfile((profileRes.data as Profile | null) ?? null);
      const memberList = (memberRes.data as OrganizationMember[]) ?? [];
      setMemberships(memberList);
      setPendingInvitations((inviteRes.data as OrganizationInvitation[]) ?? []);

      if (memberList.length > 0) {
        const stored = localStorage.getItem(ACTIVE_ORG_STORAGE_KEY);
        const exists = memberList.some((m) => m.organization_id === stored);
        const chosen = exists ? stored! : memberList[0].organization_id;
        setActiveOrgIdState(chosen);
        localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, chosen);
      } else {
        setActiveOrgIdState(null);
      }
      return memberList;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setUser(data.session?.user ?? null);
      loadUserData(data.session?.user ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      loadUserData(nextSession?.user ?? null);
    });

    return () => listener.subscription.unsubscribe();
  }, [loadUserData]);

  const setActiveOrgId = useCallback((orgId: string) => {
    setActiveOrgIdState(orgId);
    localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, orgId);
  }, []);

  const refreshAuthData = useCallback(async (): Promise<OrganizationMember[]> => {
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    if (sessionErr) {
      console.error('Session refresh error:', sessionErr);
      throw new Error(`[${sessionErr.code ?? 'AUTH_ERROR'}] ${sessionErr.message}`);
    }
    const activeSession = sessionData.session ?? session;
    const activeUser = activeSession?.user ?? user;
    if (activeSession) setSession(activeSession);
    if (activeUser) setUser(activeUser);
    return loadUserData(activeUser);
  }, [loadUserData, session, user]);

  const updateAvailability = useCallback(
    async (status: AvailabilityStatus) => {
      if (!user) return;
      const { data, error } = await supabase
        .from('profiles')
        .update({ availability_status: status })
        .eq('id', user.id)
        .select('*')
        .single();
      if (!error && data) {
        setProfile(data as Profile);
      }
    },
    [user]
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    localStorage.removeItem(ACTIVE_ORG_STORAGE_KEY);
  }, []);

  const activeMembership =
    memberships.find((m) => m.organization_id === activeOrgId) ?? memberships[0] ?? null;

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        memberships,
        activeMembership,
        pendingInvitations,
        loading,
        setActiveOrgId,
        refreshAuthData,
        updateAvailability,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
