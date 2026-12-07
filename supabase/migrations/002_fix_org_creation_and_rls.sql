-- SamparkX Incremental Migration 002
-- Fixes organization_members & organizations SELECT RLS policies and makes
-- create_organization_with_admin idempotent (prevents duplicate orgs on retry).
-- Safe to run on existing databases: does not drop tables or delete data.

-- 1. Allow users to always read their own membership rows directly
DROP POLICY IF EXISTS "Members can view org members" ON public.organization_members;
CREATE POLICY "Members can view org members"
    ON public.organization_members FOR SELECT
    USING (
        user_id = auth.uid()
        OR public.is_org_member(organization_id)
    );

-- 2. Allow creators, active members, and pending invitees to read organizations
DROP POLICY IF EXISTS "Members can view their organizations" ON public.organizations;
DROP POLICY IF EXISTS "Members or pending invitees can view organizations" ON public.organizations;
CREATE POLICY "Members or pending invitees can view organizations"
    ON public.organizations FOR SELECT
    USING (
        created_by = auth.uid()
        OR public.is_org_member(id)
        OR EXISTS (
            SELECT 1 FROM public.organization_invitations inv
            WHERE inv.organization_id = organizations.id
              AND inv.status = 'PENDING'
              AND LOWER(inv.email) = LOWER(COALESCE(
                  (SELECT email FROM public.profiles WHERE id = auth.uid()),
                  auth.jwt() ->> 'email'
              ))
        )
    );

-- 3. Make create_organization_with_admin atomic, profile-safe, and idempotent
CREATE OR REPLACE FUNCTION public.create_organization_with_admin(
    p_name TEXT,
    p_slug TEXT,
    p_description TEXT DEFAULT NULL,
    p_logo_url TEXT DEFAULT NULL
)
RETURNS public.organizations AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_email TEXT;
    v_org public.organizations;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    -- Ensure profile exists for the authenticated user
    v_email := COALESCE(
        (SELECT email FROM public.profiles WHERE id = v_user_id),
        LOWER(auth.jwt() ->> 'email'),
        v_user_id::text || '@samparkx.local'
    );

    INSERT INTO public.profiles (id, email, full_name)
    VALUES (
        v_user_id,
        LOWER(v_email),
        COALESCE(auth.jwt() -> 'user_metadata' ->> 'full_name', split_part(v_email, '@', 1))
    )
    ON CONFLICT (id) DO NOTHING;

    -- Recover existing organization created by this user with the same name (prevents duplicates)
    SELECT * INTO v_org
    FROM public.organizations
    WHERE created_by = v_user_id
      AND LOWER(TRIM(name)) = LOWER(TRIM(p_name))
    ORDER BY created_at ASC
    LIMIT 1;

    IF NOT FOUND THEN
        INSERT INTO public.organizations (name, slug, description, logo_url, created_by)
        VALUES (TRIM(p_name), LOWER(TRIM(p_slug)), p_description, p_logo_url, v_user_id)
        RETURNING * INTO v_org;
    END IF;

    -- Ensure ADMIN membership exists and is ACTIVE
    INSERT INTO public.organization_members (organization_id, user_id, role, status)
    VALUES (v_org.id, v_user_id, 'ADMIN', 'ACTIVE')
    ON CONFLICT (organization_id, user_id)
    DO UPDATE SET
        role = 'ADMIN',
        status = 'ACTIVE';

    RETURN v_org;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
