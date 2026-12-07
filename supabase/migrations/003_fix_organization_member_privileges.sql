-- SamparkX Incremental Migration 003
-- Fixes PostgreSQL SQLSTATE 42501 ("permission denied for table organization_members")
-- by granting explicit schema & least-privilege table permissions to `authenticated`
-- (while keeping RLS strictly enabled and revoking `anon` access) and pinning
-- SECURITY DEFINER function ownership to `postgres`.

-- 1. Schema usage for authenticated users
GRANT USAGE ON SCHEMA public TO authenticated;

-- 2. Revoke unrestricted table access from anon
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

-- 3. Least-privilege table grants for authenticated (RLS enforces row-level isolation)
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, UPDATE ON public.organizations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.organization_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.organization_invitations TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.events TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.incidents TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.incident_assignments TO authenticated;
GRANT SELECT, INSERT ON public.incident_activity_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.notifications TO authenticated;

-- 4. Pin SECURITY DEFINER functions to trusted `postgres` owner & restrict execution
ALTER FUNCTION public.create_organization_with_admin(TEXT, TEXT, TEXT, TEXT) OWNER TO postgres;
ALTER FUNCTION public.accept_invitation(TEXT) OWNER TO postgres;
ALTER FUNCTION public.is_org_member(UUID) OWNER TO postgres;
ALTER FUNCTION public.is_org_admin(UUID) OWNER TO postgres;
ALTER FUNCTION public.handle_new_auth_user() OWNER TO postgres;

REVOKE ALL ON FUNCTION public.create_organization_with_admin(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_organization_with_admin(TEXT, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.accept_invitation(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_invitation(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.is_org_member(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_org_member(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.is_org_admin(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_org_admin(UUID) TO authenticated;
