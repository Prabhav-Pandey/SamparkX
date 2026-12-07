import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useOrgRealtime } from '@/hooks/useOrgRealtime';
import { useToast } from '@/components/ui/Toast';
import type { Incident, IncidentActivityLog, OperationalEvent } from '@/types';

export function useResponderData() {
  const { user, activeMembership, session } = useAuth();
  const { toast } = useToast();
  const orgId = activeMembership?.organization_id;
  const accessToken = session?.access_token;

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [events, setEvents] = useState<OperationalEvent[]>([]);
  const [activityLogs, setActivityLogs] = useState<IncidentActivityLog[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    if (!orgId || !user) {
      setLoading(false);
      return;
    }

    const [incRes, evRes, logRes] = await Promise.all([
      supabase
        .from('incidents')
        .select('*, events(id, name, venue)')
        .eq('organization_id', orgId)
        .eq('assigned_responder_id', user.id)
        .order('updated_at', { ascending: false }),
      supabase.from('events').select('*').eq('organization_id', orgId).order('starts_at', { ascending: false }),
      supabase
        .from('incident_activity_logs')
        .select('*, actor:profiles!incident_activity_logs_actor_id_fkey(id, full_name, email), incident:incidents(id, incident_code, title)')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false })
        .limit(30),
    ]);

    if (incRes.data) setIncidents(incRes.data as Incident[]);
    if (evRes.data) setEvents(evRes.data as OperationalEvent[]);
    if (logRes.data) setActivityLogs(logRes.data as IncidentActivityLog[]);
    setLoading(false);
  }, [orgId, user]);

  useEffect(() => {
    setLoading(true);
    loadAll();
  }, [loadAll]);

  const { sseState } = useOrgRealtime(orgId, accessToken, (event) => {
    if (event.type !== 'SSE_CONNECTED') {
      loadAll();
      if (event.type === 'INCIDENT_ASSIGNED' && event.responderId === user?.id) {
        toast({
          title: `New Dispatch: ${event.incidentCode ?? 'Incident'}`,
          description: event.title || 'You have been assigned to a new incident',
          variant: 'info',
        });
      }
    }
  });

  return {
    orgId,
    accessToken,
    incidents,
    events,
    activityLogs,
    loading,
    sseState,
    reload: loadAll,
  };
}
