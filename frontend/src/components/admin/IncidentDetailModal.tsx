import React, { useEffect, useState } from 'react';
import { Clock, MapPin, UserCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { publishLiveEvent } from '@/services/realtimeApi';
import { INCIDENT_STATUS_STYLES, SEVERITY_STYLES, formatDateTime, formatRelativeTime } from '@/lib/utils';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import type { Incident, IncidentActivityLog, OrganizationMember } from '@/types';

interface IncidentDetailModalProps {
  incident: Incident | null;
  onClose: () => void;
  responders: OrganizationMember[];
  onUpdated: () => void;
}

export function IncidentDetailModal({ incident, onClose, responders, onUpdated }: IncidentDetailModalProps) {
  const { user, session } = useAuth();
  const { toast } = useToast();
  const [selectedResponder, setSelectedResponder] = useState('');
  const [logs, setLogs] = useState<IncidentActivityLog[]>([]);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (!incident) return;
    setSelectedResponder(incident.assigned_responder_id ?? '');
    supabase
      .from('incident_activity_logs')
      .select('*, actor:profiles!incident_activity_logs_actor_id_fkey(id, full_name, email)')
      .eq('incident_id', incident.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) setLogs(data as IncidentActivityLog[]);
      });
  }, [incident]);

  if (!incident) return null;

  const sevStyle = SEVERITY_STYLES[incident.severity];
  const stStyle = INCIDENT_STATUS_STYLES[incident.status];

  const handleAssign = async () => {
    if (!user || !selectedResponder) return;
    setUpdating(true);
    try {
      const respMember = responders.find((r) => r.user_id === selectedResponder);
      const respName = respMember?.profiles?.full_name ?? respMember?.profiles?.email ?? 'Responder';
      const nextStatus = incident.status === 'REPORTED' ? 'ASSIGNED' : incident.status;

      // Mark any prior pending assignments as REASSIGNED
      await supabase
        .from('incident_assignments')
        .update({ status: 'REASSIGNED' })
        .eq('incident_id', incident.id)
        .eq('status', 'PENDING');

      await supabase.from('incident_assignments').insert({
        incident_id: incident.id,
        organization_id: incident.organization_id,
        responder_id: selectedResponder,
        assigned_by: user.id,
        status: 'PENDING',
      });

      const { error } = await supabase
        .from('incidents')
        .update({ assigned_responder_id: selectedResponder, status: nextStatus })
        .eq('id', incident.id);
      if (error) throw error;

      await supabase.from('incident_activity_logs').insert({
        incident_id: incident.id,
        organization_id: incident.organization_id,
        actor_id: user.id,
        action_type: 'INCIDENT_ASSIGNED',
        previous_status: incident.status,
        new_status: nextStatus,
        message: `Assigned to ${respName}`,
      });

      await supabase.from('notifications').insert({
        organization_id: incident.organization_id,
        user_id: selectedResponder,
        incident_id: incident.id,
        title: `Assigned: ${incident.incident_code}`,
        body: `${incident.title} · ${incident.location}`,
        type: 'ASSIGNMENT',
      });

      if (session?.access_token) {
        await publishLiveEvent(session.access_token, {
          type: 'INCIDENT_ASSIGNED',
          organizationId: incident.organization_id,
          eventId: incident.event_id,
          incidentId: incident.id,
          incidentCode: incident.incident_code,
          title: incident.title,
          severity: incident.severity,
          status: nextStatus,
          responderId: selectedResponder,
          responderName: respName,
          message: `${incident.incident_code} assigned to ${respName}`,
        });
      }

      toast({ title: 'Responder assigned', description: respName, variant: 'success' });
      onUpdated();
      onClose();
    } catch (err: unknown) {
      toast({
        title: 'Assignment failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    } finally {
      setUpdating(false);
    }
  };

  const handleCloseIncident = async () => {
    if (!user) return;
    setUpdating(true);
    try {
      const { error } = await supabase
        .from('incidents')
        .update({ status: 'CLOSED' })
        .eq('id', incident.id);
      if (error) throw error;

      await supabase.from('incident_activity_logs').insert({
        incident_id: incident.id,
        organization_id: incident.organization_id,
        actor_id: user.id,
        action_type: 'INCIDENT_CLOSED',
        previous_status: incident.status,
        new_status: 'CLOSED',
        message: `Incident ${incident.incident_code} closed by Control Room`,
      });

      if (session?.access_token) {
        await publishLiveEvent(session.access_token, {
          type: 'STATUS_UPDATED',
          organizationId: incident.organization_id,
          eventId: incident.event_id,
          incidentId: incident.id,
          incidentCode: incident.incident_code,
          title: incident.title,
          severity: incident.severity,
          status: 'CLOSED',
          responderId: incident.assigned_responder_id ?? undefined,
          message: `${incident.incident_code} closed by Control Room`,
        });
      }

      toast({ title: `${incident.incident_code} closed`, variant: 'success' });
      onUpdated();
      onClose();
    } catch (err: unknown) {
      toast({
        title: 'Could not close incident',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    } finally {
      setUpdating(false);
    }
  };

  return (
    <Modal
      open={!!incident}
      onClose={onClose}
      title={`${incident.incident_code} · ${incident.title}`}
      subtitle={incident.events?.name ?? 'Incident Details'}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={sevStyle.badge} dotColor={sevStyle.dot}>
            {sevStyle.label}
          </Badge>
          <Badge className={stStyle.badge}>{stStyle.label}</Badge>
          <Badge className="border-slate-700 bg-slate-800/70 text-slate-300">{incident.category}</Badge>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed">{incident.description}</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-slate-800 bg-[#0B1020] p-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 text-indigo-400" />
            <span>{incident.location}</span>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 text-indigo-400" />
            <span>Created {formatDateTime(incident.created_at)}</span>
          </div>
        </div>

        {/* Assign / Reassign Responder */}
        {incident.status !== 'CLOSED' && (
          <div className="rounded-lg border border-slate-800 bg-[#182235]/60 p-4 space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <UserCheck className="h-4 w-4 text-indigo-400" /> Assign / Reassign Primary Responder
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={selectedResponder}
                onChange={(e) => setSelectedResponder(e.target.value)}
                className="flex-1 rounded-lg border border-slate-700 bg-[#0B1020] px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Select responder...</option>
                {responders.map((r) => (
                  <option key={r.user_id} value={r.user_id}>
                    {r.profiles?.full_name ?? r.profiles?.email} ({r.profiles?.availability_status ?? 'ONLINE'})
                  </option>
                ))}
              </select>
              <Button size="sm" loading={updating} disabled={!selectedResponder} onClick={handleAssign}>
                Dispatch Responder
              </Button>
              {incident.status === 'RESOLVED' && (
                <Button size="sm" variant="secondary" loading={updating} onClick={handleCloseIncident}>
                  Close Incident
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Activity Timeline */}
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Activity Timeline
          </h4>
          <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
            {logs.length === 0 ? (
              <p className="text-xs text-slate-500">No activity recorded yet.</p>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="flex items-start gap-3 rounded-lg border border-slate-800/70 bg-[#0B1020]/70 p-2.5">
                  <div className="mt-1 h-2 w-2 rounded-full bg-indigo-400 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-slate-200">{log.message}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {log.actor?.full_name ?? 'System'} · {formatRelativeTime(log.created_at)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
