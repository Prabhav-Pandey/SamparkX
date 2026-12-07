import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useOrgRealtime } from '@/hooks/useOrgRealtime';
import { fetchTcpClients } from '@/services/realtimeApi';
import { useToast } from '@/components/ui/Toast';
import type {
  Incident,
  IncidentActivityLog,
  OperationalEvent,
  OrganizationInvitation,
  OrganizationMember,
  TcpClientInfo,
} from '@/types';

export function useAdminOrgData() {
  const { activeMembership, session } = useAuth();
  const { toast } = useToast();
  const orgId = activeMembership?.organization_id;
  const accessToken = session?.access_token;

  const [events, setEvents] = useState<OperationalEvent[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitation[]>([]);
  const [activityLogs, setActivityLogs] = useState<IncidentActivityLog[]>([]);
  const [tcpClients, setTcpClients] = useState<TcpClientInfo[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    if (!orgId) {
      setLoading(false);
      return;
    }

    const [evRes, incRes, memRes, invRes, logRes] = await Promise.all([
      supabase.from('events').select('*').eq('organization_id', orgId).order('starts_at', { ascending: false }),
      supabase
        .from('incidents')
        .select('*, events(id, name, venue), responder:profiles!incidents_assigned_responder_id_fkey(id, full_name, email, availability_status)')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false }),
      supabase
        .from('organization_members')
        .select('*, profiles(*)')
        .eq('organization_id', orgId)
        .eq('status', 'ACTIVE')
        .order('joined_at', { ascending: true }),
      supabase
        .from('organization_invitations')
        .select('*')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false }),
      supabase
        .from('incident_activity_logs')
        .select('*, actor:profiles!incident_activity_logs_actor_id_fkey(id, full_name, email), incident:incidents(id, incident_code, title)')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false })
        .limit(30),
    ]);

    if (evRes.data) setEvents(evRes.data as OperationalEvent[]);
    if (incRes.data) setIncidents(incRes.data as Incident[]);
    if (memRes.data) setMembers(memRes.data as OrganizationMember[]);
    if (invRes.data) setInvitations(invRes.data as OrganizationInvitation[]);
    if (logRes.data) setActivityLogs(logRes.data as IncidentActivityLog[]);

    if (accessToken) {
      const clients = await fetchTcpClients(accessToken, orgId);
      setTcpClients(clients);
    }

    setLoading(false);
  }, [orgId, accessToken]);

  useEffect(() => {
    setLoading(true);
    loadAll();
  }, [loadAll]);

  const { sseState, liveEvents } = useOrgRealtime(orgId, accessToken, (event) => {
    if (event.type !== 'SSE_CONNECTED') {
      loadAll();
      if (event.type === 'ASSIGNMENT_ACCEPTED' || event.type === 'STATUS_UPDATED' || event.type === 'INCIDENT_RESOLVED') {
        toast({
          title: `${event.incidentCode ?? 'Incident'} · ${event.status ?? event.type}`,
          description: event.message || 'Live update received from field operations',
          variant: event.type === 'INCIDENT_RESOLVED' ? 'success' : 'info',
        });
      }
    }
  });

  return {
    orgId,
    accessToken,
    events,
    incidents,
    members,
    invitations,
    activityLogs,
    tcpClients,
    loading,
    sseState,
    liveEvents,
    reload: loadAll,
  };
}
