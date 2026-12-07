-- Read-only diagnostic SQL for Supabase SQL Editor
-- Inspects function owner, SECURITY DEFINER, table privileges, and RLS policies.

-- 1. Check RPC & helper function owners, security_definer, and search_path
SELECT
    n.nspname AS schema_name,
    p.proname AS function_name,
    pg_get_userbyid(p.proowner) AS owner,
    p.prosecdef AS is_security_definer,
    p.proconfig AS function_config
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
      'create_organization_with_admin',
      'accept_invitation',
      'is_org_member',
      'is_org_admin',
      'handle_new_auth_user'
  )
ORDER BY p.proname;

-- 2. Check table-level privileges for authenticated, anon, and postgres
SELECT
    table_schema,
    table_name,
    grantee,
    string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('authenticated', 'anon', 'PUBLIC', 'postgres')
GROUP BY table_schema, table_name, grantee
ORDER BY table_name, grantee;

-- 3. Check RLS enabled status and policies on public tables
SELECT
    c.relname AS table_name,
    c.relrowsecurity AS rls_enabled,
    pol.polname AS policy_name,
    pol.polcmd AS command
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
LEFT JOIN pg_policy pol ON pol.polrelid = c.oid
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
ORDER BY c.relname, pol.polname;
