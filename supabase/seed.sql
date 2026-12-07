-- SamparkX Repeatable Demo Seed Script
-- Prerequisite:
--   1. Run supabase/migrations/001_initial_schema.sql
--   2. Create two real accounts via Supabase Auth (or the SamparkX Sign Up page):
--        Admin:     admin@samparkx.demo
--        Responder: responder@samparkx.demo
--   3. Execute this script in the Supabase SQL Editor.

DO $$
DECLARE
    v_admin_id UUID;
    v_responder_id UUID;
    v_org_id UUID;
    v_event_id UUID;
    v_inc1_id UUID;
    v_inc2_id UUID;
    v_inc3_id UUID;
BEGIN
    SELECT id INTO v_admin_id FROM public.profiles WHERE LOWER(email) = 'admin@samparkx.demo' LIMIT 1;
    SELECT id INTO v_responder_id FROM public.profiles WHERE LOWER(email) = 'responder@samparkx.demo' LIMIT 1;

    IF v_admin_id IS NULL THEN
        RAISE EXCEPTION 'Demo admin profile (admin@samparkx.demo) not found. Sign up via Supabase Auth first.';
    END IF;

    -- 1. Organization: SamparkX Demo Operations
    INSERT INTO public.organizations (name, slug, description, created_by)
    VALUES (
        'SamparkX Demo Operations',
        'samparkx-demo-ops',
        'Multi-unit emergency coordination and live event command center.',
        v_admin_id
    )
    ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
    RETURNING id INTO v_org_id;

    -- 2. Memberships
    INSERT INTO public.organization_members (organization_id, user_id, role, status)
    VALUES (v_org_id, v_admin_id, 'ADMIN', 'ACTIVE')
    ON CONFLICT (organization_id, user_id) DO NOTHING;

    IF v_responder_id IS NOT NULL THEN
        INSERT INTO public.organization_members (organization_id, user_id, role, status)
        VALUES (v_org_id, v_responder_id, 'RESPONDER', 'ACTIVE')
        ON CONFLICT (organization_id, user_id) DO NOTHING;
    END IF;

    -- 3. Operational Event: City Operations & Safety Summit 2026
    SELECT id INTO v_event_id
    FROM public.events
    WHERE organization_id = v_org_id AND name = 'City Operations & Safety Summit 2026'
    LIMIT 1;

    IF v_event_id IS NULL THEN
        INSERT INTO public.events (organization_id, name, description, venue, status, starts_at, ends_at, created_by)
        VALUES (
            v_org_id,
            'City Operations & Safety Summit 2026',
            'Annual municipal emergency readiness summit with 12,000 attendees across 4 concourses.',
            'Metro Convention Center · Hall A-D',
            'ACTIVE',
            NOW() - INTERVAL '1 hour',
            NOW() + INTERVAL '10 hours',
            v_admin_id
        )
        RETURNING id INTO v_event_id;
    END IF;

    -- 4. Demo Incidents
    INSERT INTO public.incidents (
        incident_code, organization_id, event_id, title, description,
        category, severity, location, status, assigned_responder_id, created_by
    )
    VALUES (
        'RX-1001', v_org_id, v_event_id,
        'Medical assistance required',
        'Visitor experiencing dizziness near West Medical Booth. First-aid kit and stretcher requested.',
        'MEDICAL', 'CRITICAL', 'West Concourse · Gate 2',
        CASE WHEN v_responder_id IS NOT NULL THEN 'ASSIGNED' ELSE 'REPORTED' END,
        v_responder_id, v_admin_id
    )
    ON CONFLICT (organization_id, incident_code) DO NOTHING
    RETURNING id INTO v_inc1_id;

    INSERT INTO public.incidents (
        incident_code, organization_id, event_id, title, description,
        category, severity, location, status, assigned_responder_id, created_by
    )
    VALUES (
        'RX-1002', v_org_id, v_event_id,
        'Electrical fault reported',
        'Backup generator breaker tripped in Hall B AV control bay. Maintenance team needed.',
        'ELECTRICAL', 'HIGH', 'Hall B · AV Control Bay',
        CASE WHEN v_responder_id IS NOT NULL THEN 'EN_ROUTE' ELSE 'REPORTED' END,
        v_responder_id, v_admin_id
    )
    ON CONFLICT (organization_id, incident_code) DO NOTHING
    RETURNING id INTO v_inc2_id;

    INSERT INTO public.incidents (
        incident_code, organization_id, event_id, title, description,
        category, severity, location, status, created_by
    )
    VALUES (
        'RX-1003', v_org_id, v_event_id,
        'Security assistance requested',
        'Unattended baggage reported near VIP Registration Desk. Perimeter check required.',
        'SECURITY', 'MEDIUM', 'Main Lobby · VIP Desk',
        'REPORTED', v_admin_id
    )
    ON CONFLICT (organization_id, incident_code) DO NOTHING
    RETURNING id INTO v_inc3_id;

    -- 5. Activity Logs for newly inserted demo incidents
    IF v_inc1_id IS NOT NULL THEN
        INSERT INTO public.incident_activity_logs (incident_id, organization_id, actor_id, action_type, new_status, message)
        VALUES (v_inc1_id, v_org_id, v_admin_id, 'INCIDENT_CREATED', 'REPORTED', 'Incident RX-1001 reported: Medical assistance required');
        IF v_responder_id IS NOT NULL THEN
            INSERT INTO public.incident_assignments (incident_id, organization_id, responder_id, assigned_by, status)
            VALUES (v_inc1_id, v_org_id, v_responder_id, v_admin_id, 'PENDING');
        END IF;
    END IF;

    IF v_inc2_id IS NOT NULL THEN
        INSERT INTO public.incident_activity_logs (incident_id, organization_id, actor_id, action_type, new_status, message)
        VALUES (v_inc2_id, v_org_id, v_admin_id, 'INCIDENT_CREATED', 'EN_ROUTE', 'Incident RX-1002 reported: Electrical fault reported');
    END IF;

    IF v_inc3_id IS NOT NULL THEN
        INSERT INTO public.incident_activity_logs (incident_id, organization_id, actor_id, action_type, new_status, message)
        VALUES (v_inc3_id, v_org_id, v_admin_id, 'INCIDENT_CREATED', 'REPORTED', 'Incident RX-1003 reported: Security assistance requested');
    END IF;
END $$;
