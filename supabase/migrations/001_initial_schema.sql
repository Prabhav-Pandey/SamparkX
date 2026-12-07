-- SamparkX Initial Database Schema & Row Level Security
-- Multi-organization emergency & operations coordination SaaS

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    avatar_url TEXT,
    availability_status TEXT NOT NULL DEFAULT 'ONLINE'
        CHECK (availability_status IN ('ONLINE', 'BUSY', 'OFFLINE')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT,
    logo_url TEXT,
    created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.organization_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('ADMIN', 'RESPONDER')),
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.organization_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'RESPONDER' CHECK (role IN ('RESPONDER', 'ADMIN')),
    invite_code TEXT NOT NULL UNIQUE DEFAULT UPPER(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED')),
    invited_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    accepted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days')
);

CREATE TABLE IF NOT EXISTS public.events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    venue TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PLANNED' CHECK (status IN ('PLANNED', 'ACTIVE', 'COMPLETED', 'CANCELLED')),
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT events_valid_dates CHECK (ends_at >= starts_at)
);

CREATE TABLE IF NOT EXISTS public.incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    incident_code TEXT NOT NULL,
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('MEDICAL', 'FIRE', 'SECURITY', 'ELECTRICAL', 'LOGISTICS', 'CROWD_CONTROL', 'OTHER')),
    severity TEXT NOT NULL CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    location TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'REPORTED'
        CHECK (status IN ('REPORTED', 'ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ON_SITE', 'IN_PROGRESS', 'RESOLVED', 'CLOSED')),
    assigned_responder_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, incident_code)
);

CREATE TABLE IF NOT EXISTS public.incident_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    responder_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    assigned_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'COMPLETED', 'REASSIGNED')),
    notes TEXT,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    responded_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.incident_activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    action_type TEXT NOT NULL,
    previous_status TEXT,
    new_status TEXT,
    message TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    incident_id UUID REFERENCES public.incidents(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'INFO',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_org_members_org_user ON public.organization_members(organization_id, user_id);
CREATE INDEX IF NOT EXISTS idx_org_members_user ON public.organization_members(user_id);
CREATE INDEX IF NOT EXISTS idx_org_invites_org_status ON public.organization_invitations(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_org_invites_email ON public.organization_invitations(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_events_org_status ON public.events(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_incidents_org_status ON public.incidents(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_incidents_event ON public.incidents(event_id);
CREATE INDEX IF NOT EXISTS idx_incidents_responder ON public.incidents(assigned_responder_id);
CREATE INDEX IF NOT EXISTS idx_assignments_incident ON public.incident_assignments(incident_id);
CREATE INDEX IF NOT EXISTS idx_assignments_responder ON public.incident_assignments(responder_id, status);
CREATE INDEX IF NOT EXISTS idx_activity_incident ON public.incident_activity_logs(incident_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_org ON public.incident_activity_logs(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, is_read, created_at DESC);

-- ============================================================================
-- 3. TRIGGERS FOR UPDATED_AT & PROFILE SYNC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_organizations_updated_at ON public.organizations;
CREATE TRIGGER trg_organizations_updated_at
    BEFORE UPDATE ON public.organizations
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_events_updated_at ON public.events;
CREATE TRIGGER trg_events_updated_at
    BEFORE UPDATE ON public.events
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_incidents_updated_at ON public.incidents;
CREATE TRIGGER trg_incidents_updated_at
    BEFORE UPDATE ON public.incidents
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Automatically create a profile row when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name, avatar_url)
    VALUES (
        NEW.id,
        LOWER(NEW.email),
        COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(NEW.email, '@', 1)),
        NEW.raw_user_meta_data ->> 'avatar_url'
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ============================================================================
-- 4. SECURITY HELPER FUNCTIONS & RPCs
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_org_member(p_org_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1
        FROM public.organization_members
        WHERE organization_id = p_org_id
          AND user_id = auth.uid()
          AND status = 'ACTIVE'
    );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.is_org_admin(p_org_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1
        FROM public.organization_members
        WHERE organization_id = p_org_id
          AND user_id = auth.uid()
          AND role = 'ADMIN'
          AND status = 'ACTIVE'
    );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.create_organization_with_admin(
    p_name TEXT,
    p_slug TEXT,
    p_description TEXT DEFAULT NULL,
    p_logo_url TEXT DEFAULT NULL
)
RETURNS public.organizations AS $$
DECLARE
    v_org public.organizations;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    INSERT INTO public.organizations (name, slug, description, logo_url, created_by)
    VALUES (p_name, LOWER(TRIM(p_slug)), p_description, p_logo_url, auth.uid())
    RETURNING * INTO v_org;

    INSERT INTO public.organization_members (organization_id, user_id, role, status)
    VALUES (v_org.id, auth.uid(), 'ADMIN', 'ACTIVE');

    RETURN v_org;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.accept_invitation(p_invite_code TEXT)
RETURNS public.organization_members AS $$
DECLARE
    v_invite public.organization_invitations;
    v_user_email TEXT;
    v_member public.organization_members;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    SELECT COALESCE(
        (SELECT LOWER(email) FROM public.profiles WHERE id = auth.uid()),
        LOWER(auth.jwt() ->> 'email')
    ) INTO v_user_email;

    SELECT * INTO v_invite
    FROM public.organization_invitations
    WHERE invite_code = TRIM(p_invite_code)
      AND status = 'PENDING'
      AND expires_at > NOW()
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid, expired, or already used invitation code';
    END IF;

    IF LOWER(v_invite.email) <> v_user_email THEN
        RAISE EXCEPTION 'This invitation was issued for a different email address';
    END IF;

    INSERT INTO public.organization_members (organization_id, user_id, role, status)
    VALUES (v_invite.organization_id, auth.uid(), v_invite.role, 'ACTIVE')
    ON CONFLICT (organization_id, user_id)
    DO UPDATE SET status = 'ACTIVE'
    RETURNING * INTO v_member;

    UPDATE public.organization_invitations
    SET status = 'ACCEPTED',
        accepted_by = auth.uid()
    WHERE id = v_invite.id;

    RETURN v_member;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Profiles: users can view profiles of members in shared organizations, and update only their own
CREATE POLICY "Users can view own and co-member profiles"
    ON public.profiles FOR SELECT
    USING (
        id = auth.uid()
        OR EXISTS (
            SELECT 1
            FROM public.organization_members m1
            JOIN public.organization_members m2 ON m1.organization_id = m2.organization_id
            WHERE m1.user_id = auth.uid()
              AND m2.user_id = profiles.id
              AND m1.status = 'ACTIVE'
              AND m2.status = 'ACTIVE'
        )
    );

CREATE POLICY "Users can update own profile"
    ON public.profiles FOR UPDATE
    USING (id = auth.uid())
    WITH CHECK (id = auth.uid());

-- Organizations: visible to members; created via RPC or authenticated user; updated only by admins
CREATE POLICY "Members or pending invitees can view organizations"
    ON public.organizations FOR SELECT
    USING (
        public.is_org_member(id)
        OR EXISTS (
            SELECT 1 FROM public.organization_invitations inv
            WHERE inv.organization_id = organizations.id
              AND inv.status = 'PENDING'
              AND LOWER(inv.email) = LOWER((SELECT email FROM public.profiles WHERE id = auth.uid()))
        )
    );

CREATE POLICY "Admins can update their organizations"
    ON public.organizations FOR UPDATE
    USING (public.is_org_admin(id))
    WITH CHECK (public.is_org_admin(id));

-- Organization Members: members can see org roster; only admins can manage roles/status (never self-promote)
CREATE POLICY "Members can view org members"
    ON public.organization_members FOR SELECT
    USING (public.is_org_member(organization_id));

CREATE POLICY "Admins can insert org members"
    ON public.organization_members FOR INSERT
    WITH CHECK (public.is_org_admin(organization_id));

CREATE POLICY "Admins can update org members"
    ON public.organization_members FOR UPDATE
    USING (public.is_org_admin(organization_id))
    WITH CHECK (public.is_org_admin(organization_id));

CREATE POLICY "Admins can remove org members"
    ON public.organization_members FOR DELETE
    USING (public.is_org_admin(organization_id));

-- Invitations: admins manage org invitations; invited user can view their own pending invitations
CREATE POLICY "Admins or invitees can view invitations"
    ON public.organization_invitations FOR SELECT
    USING (
        public.is_org_admin(organization_id)
        OR LOWER(email) = LOWER((SELECT email FROM public.profiles WHERE id = auth.uid()))
    );

CREATE POLICY "Admins can create invitations"
    ON public.organization_invitations FOR INSERT
    WITH CHECK (public.is_org_admin(organization_id) AND invited_by = auth.uid());

CREATE POLICY "Admins can update invitations"
    ON public.organization_invitations FOR UPDATE
    USING (public.is_org_admin(organization_id))
    WITH CHECK (public.is_org_admin(organization_id));

CREATE POLICY "Admins can delete invitations"
    ON public.organization_invitations FOR DELETE
    USING (public.is_org_admin(organization_id));

-- Events: all org members can view; only admins can create/update/delete
CREATE POLICY "Org members can view events"
    ON public.events FOR SELECT
    USING (public.is_org_member(organization_id));

CREATE POLICY "Org admins can create events"
    ON public.events FOR INSERT
    WITH CHECK (public.is_org_admin(organization_id) AND created_by = auth.uid());

CREATE POLICY "Org admins can update events"
    ON public.events FOR UPDATE
    USING (public.is_org_admin(organization_id))
    WITH CHECK (public.is_org_admin(organization_id));

-- Incidents: admins see all org incidents; responders see incidents assigned to them
CREATE POLICY "Admins see all org incidents, responders see assigned incidents"
    ON public.incidents FOR SELECT
    USING (
        public.is_org_admin(organization_id)
        OR (
            public.is_org_member(organization_id)
            AND (
                assigned_responder_id = auth.uid()
                OR EXISTS (
                    SELECT 1 FROM public.incident_assignments ia
                    WHERE ia.incident_id = incidents.id
                      AND ia.responder_id = auth.uid()
                )
            )
        )
    );

CREATE POLICY "Org admins can create incidents"
    ON public.incidents FOR INSERT
    WITH CHECK (public.is_org_admin(organization_id) AND created_by = auth.uid());

CREATE POLICY "Admins or assigned responders can update incidents"
    ON public.incidents FOR UPDATE
    USING (
        public.is_org_admin(organization_id)
        OR (public.is_org_member(organization_id) AND assigned_responder_id = auth.uid())
    )
    WITH CHECK (
        public.is_org_admin(organization_id)
        OR (
            public.is_org_member(organization_id)
            AND (
                assigned_responder_id = auth.uid()
                OR (assigned_responder_id IS NULL AND status = 'REPORTED')
            )
        )
    );

-- Incident Assignments: admins manage all; responders view & update their own assignments
CREATE POLICY "Admins see all assignments, responders see own"
    ON public.incident_assignments FOR SELECT
    USING (
        public.is_org_admin(organization_id)
        OR responder_id = auth.uid()
    );

CREATE POLICY "Org admins can create assignments"
    ON public.incident_assignments FOR INSERT
    WITH CHECK (public.is_org_admin(organization_id) AND assigned_by = auth.uid());

CREATE POLICY "Admins or assigned responder can update assignment"
    ON public.incident_assignments FOR UPDATE
    USING (
        public.is_org_admin(organization_id)
        OR responder_id = auth.uid()
    )
    WITH CHECK (
        public.is_org_admin(organization_id)
        OR responder_id = auth.uid()
    );

-- Incident Activity Logs: append-only for authorized org members
CREATE POLICY "Authorized members can view activity logs"
    ON public.incident_activity_logs FOR SELECT
    USING (
        public.is_org_admin(organization_id)
        OR EXISTS (
            SELECT 1 FROM public.incidents i
            WHERE i.id = incident_activity_logs.incident_id
              AND i.assigned_responder_id = auth.uid()
        )
    );

CREATE POLICY "Authorized members can append activity logs"
    ON public.incident_activity_logs FOR INSERT
    WITH CHECK (
        public.is_org_member(organization_id)
        AND (actor_id IS NULL OR actor_id = auth.uid())
    );

-- Notifications: users see and mark-read only their own notifications
CREATE POLICY "Users see own notifications"
    ON public.notifications FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Org members can create notifications in their org"
    ON public.notifications FOR INSERT
    WITH CHECK (public.is_org_member(organization_id));

CREATE POLICY "Users can update own notifications"
    ON public.notifications FOR UPDATE
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());
