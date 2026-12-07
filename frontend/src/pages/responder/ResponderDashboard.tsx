import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, MapPin, Navigation, ShieldCheck, Wrench } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useResponderData } from '@/hooks/useResponderData';
import { publishLiveEvent } from '@/services/realtimeApi';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';
import { INCIDENT_STATUS_STYLES, SEVERITY_STYLES, formatRelativeTime } from '@/lib/utils';
import type { Incident, IncidentStatus } from '@/types';

export function ResponderDashboard() {
  const { user, profile, session } = useAuth();
  const { orgId, incidents, sseState, reload } = useResponderData();
  const { toast } = useToast();

  const [notesByIncident, setNotesByIncident] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const pendingAssignments = useMemo(
    () => incidents.filter((i) => i.status === 'ASSIGNED'),
    [incidents]
  );
  const activeAssignments = useMemo(
    () => incidents.filter((i) => ['ACCEPTED', 'EN_ROUTE', 'ON_SITE', 'IN_PROGRESS'].includes(i.status)),
    [incidents]
  );
  const completedAssignments = useMemo(
    () => incidents.filter((i) => ['RESOLVED', 'CLOSED'].includes(i.status)),
    [incidents]
  );

  const handleAccept = async (inc: Incident) => {
    if (!user || !orgId) return;
    setBusyId(inc.id);
    try {
      await supabase
        .from('incident_assignments')
        .update({ status: 'ACCEPTED', responded_at: new Date().toISOString() })
        .eq('incident_id', inc.id)
        .eq('responder_id', user.id)
        .eq('status', 'PENDING');

      const { error } = await supabase
        .from('incidents')
        .update({ status: 'ACCEPTED' })
        .eq('id', inc.id);
      if (error) throw error;

      await supabase.from('incident_activity_logs').insert({
        incident_id: inc.id,
        organization_id: orgId,
        actor_id: user.id,
        action_type: 'ASSIGNMENT_ACCEPTED',
        previous_status: inc.status,
        new_status: 'ACCEPTED',
        message: `${profile?.full_name ?? 'Responder'} accepted assignment ${inc.incident_code}`,
      });

      if (session?.access_token) {
        await publishLiveEvent(session.access_token, {
          type: 'ASSIGNMENT_ACCEPTED',
          organizationId: orgId,
          eventId: inc.event_id,
          incidentId: inc.id,
          incidentCode: inc.incident_code,
          title: inc.title,
          severity: inc.severity,
          status: 'ACCEPTED',
          responderId: user.id,
          responderName: profile?.full_name,
          message: `${profile?.full_name ?? 'Responder'} accepted ${inc.incident_code}`,
        });
      }

      toast({ title: `Accepted ${inc.incident_code}`, variant: 'success' });
      reload();
    } catch (err: unknown) {
      toast({
        title: 'Could not accept assignment',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (inc: Incident) => {
    if (!user || !orgId) return;
    setBusyId(inc.id);
    try {
      await supabase
        .from('incident_assignments')
        .update({ status: 'DECLINED', responded_at: new Date().toISOString() })
        .eq('incident_id', inc.id)
        .eq('responder_id', user.id)
        .eq('status', 'PENDING');

      const { error } = await supabase
        .from('incidents')
        .update({ status: 'REPORTED', assigned_responder_id: null })
        .eq('id', inc.id);
      if (error) throw error;

      await supabase.from('incident_activity_logs').insert({
        incident_id: inc.id,
        organization_id: orgId,
        actor_id: user.id,
        action_type: 'ASSIGNMENT_DECLINED',
        previous_status: inc.status,
        new_status: 'REPORTED',
        message: `${profile?.full_name ?? 'Responder'} declined assignment ${inc.incident_code}`,
      });

      if (session?.access_token) {
        await publishLiveEvent(session.access_token, {
          type: 'STATUS_UPDATED',
          organizationId: orgId,
          eventId: inc.event_id,
          incidentId: inc.id,
          incidentCode: inc.incident_code,
          status: 'REPORTED',
          message: `${profile?.full_name ?? 'Responder'} declined ${inc.incident_code}; returned to dispatch queue`,
        });
      }

      toast({ title: `Declined ${inc.incident_code}`, variant: 'info' });
      reload();
    } catch (err: unknown) {
      toast({
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusUpdate = async (inc: Incident, nextStatus: IncidentStatus) => {
    if (!user || !orgId) return;
    setBusyId(inc.id);
    const note = notesByIncident[inc.id]?.trim();
    try {
      const { error } = await supabase
        .from('incidents')
        .update({ status: nextStatus })
        .eq('id', inc.id);
      if (error) throw error;

      if (nextStatus === 'RESOLVED') {
        await supabase
          .from('incident_assignments')
          .update({ status: 'COMPLETED' })
          .eq('incident_id', inc.id)
          .eq('responder_id', user.id);
      }

      const logMsg = note
        ? `${inc.incident_code} → ${nextStatus}: ${note}`
        : `${profile?.full_name ?? 'Responder'} updated ${inc.incident_code} to ${nextStatus}`;

      await supabase.from('incident_activity_logs').insert({
        incident_id: inc.id,
        organization_id: orgId,
        actor_id: user.id,
        action_type: nextStatus === 'RESOLVED' ? 'INCIDENT_RESOLVED' : 'STATUS_UPDATED',
        previous_status: inc.status,
        new_status: nextStatus,
        message: logMsg,
      });

      if (session?.access_token) {
        await publishLiveEvent(session.access_token, {
          type: nextStatus === 'RESOLVED' ? 'INCIDENT_RESOLVED' : 'STATUS_UPDATED',
          organizationId: orgId,
          eventId: inc.event_id,
          incidentId: inc.id,
          incidentCode: inc.incident_code,
          title: inc.title,
          severity: inc.severity,
          status: nextStatus,
          responderId: user.id,
          responderName: profile?.full_name,
          message: logMsg,
        });
      }

      setNotesByIncident((prev) => ({ ...prev, [inc.id]: '' }));
      toast({ title: `${inc.incident_code} → ${nextStatus}`, variant: 'success' });
      reload();
    } catch (err: unknown) {
      toast({
        title: 'Status update failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardLayout sseState={sseState}>
      <div className="space-y-6">
        {/* Welcome Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-white">
              Welcome, {profile?.full_name ?? 'Field Responder'}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Receive live dispatches, acknowledge assignments, and update field status in real time
            </p>
          </div>
          <Badge className="self-start sm:self-auto border-emerald-500/30 bg-emerald-500/10 text-emerald-300 px-3 py-1">
            Status: {profile?.availability_status ?? 'ONLINE'}
          </Badge>
        </div>

        {/* Pending Acknowledgements */}
        <Card className={pendingAssignments.length > 0 ? 'border-amber-500/40' : ''}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-400" /> Pending Assignments ({pendingAssignments.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingAssignments.length === 0 ? (
              <p className="text-xs text-slate-500">No pending dispatches awaiting your acknowledgement.</p>
            ) : (
              pendingAssignments.map((inc) => {
                const sev = SEVERITY_STYLES[inc.severity];
                return (
                  <div
                    key={inc.id}
                    className="rounded-xl border border-amber-500/30 bg-[#0B1020] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-indigo-300">{inc.incident_code}</span>
                        <Badge className={sev.badge} dotColor={sev.dot}>
                          {sev.label}
                        </Badge>
                        <span className="text-[11px] text-slate-500">{formatRelativeTime(inc.updated_at)}</span>
                      </div>
                      <h4 className="text-sm font-semibold text-white">{inc.title}</h4>
                      <p className="text-xs text-slate-400">{inc.description}</p>
                      <p className="flex items-center gap-1.5 text-xs text-slate-400 pt-1">
                        <MapPin className="h-3.5 w-3.5 text-indigo-400" /> {inc.location} · {inc.events?.name}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant="danger"
                        loading={busyId === inc.id}
                        onClick={() => handleDecline(inc)}
                      >
                        Decline
                      </Button>
                      <Button
                        size="sm"
                        variant="success"
                        loading={busyId === inc.id}
                        onClick={() => handleAccept(inc)}
                      >
                        Accept Dispatch
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Active Assignments */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-indigo-400" /> Active Field Assignments ({activeAssignments.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {activeAssignments.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                title="No active assignments"
                description="Accepted incidents will appear here with rapid field status controls."
              />
            ) : (
              activeAssignments.map((inc) => {
                const sev = SEVERITY_STYLES[inc.severity];
                const st = INCIDENT_STATUS_STYLES[inc.status];
                return (
                  <div key={inc.id} className="rounded-xl border border-slate-800 bg-[#0B1020] p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-indigo-300">{inc.incident_code}</span>
                        <h4 className="text-sm font-semibold text-white">{inc.title}</h4>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge className={sev.badge} dotColor={sev.dot}>
                          {sev.label}
                        </Badge>
                        <Badge className={st.badge}>{st.label}</Badge>
                      </div>
                    </div>

                    <p className="text-xs text-slate-300">{inc.description}</p>
                    <p className="flex items-center gap-1.5 text-xs text-slate-400">
                      <MapPin className="h-3.5 w-3.5 text-indigo-400" /> {inc.location}
                    </p>

                    <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-800/80">
                      <input
                        type="text"
                        value={notesByIncident[inc.id] ?? ''}
                        onChange={(e) => setNotesByIncident((p) => ({ ...p, [inc.id]: e.target.value }))}
                        placeholder="Add field progress note (optional)..."
                        className="flex-1 rounded-lg border border-slate-700/80 bg-[#111827] px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                      <div className="flex flex-wrap gap-2">
                        {inc.status !== 'EN_ROUTE' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busyId === inc.id}
                            onClick={() => handleStatusUpdate(inc, 'EN_ROUTE')}
                          >
                            <Navigation className="h-3 w-3" /> En Route
                          </Button>
                        )}
                        {inc.status !== 'ON_SITE' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busyId === inc.id}
                            onClick={() => handleStatusUpdate(inc, 'ON_SITE')}
                          >
                            On Site
                          </Button>
                        )}
                        {inc.status !== 'IN_PROGRESS' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busyId === inc.id}
                            onClick={() => handleStatusUpdate(inc, 'IN_PROGRESS')}
                          >
                            <Wrench className="h-3 w-3" /> In Progress
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="success"
                          loading={busyId === inc.id}
                          onClick={() => handleStatusUpdate(inc, 'RESOLVED')}
                        >
                          <CheckCircle2 className="h-3 w-3" /> Mark Resolved
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Completed Assignments */}
        {completedAssignments.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Completed Assignments ({completedAssignments.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {completedAssignments.slice(0, 5).map((inc) => (
                <div
                  key={inc.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800/70 bg-[#0B1020]/60 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-indigo-300">{inc.incident_code}</span>
                    <span className="text-slate-200">{inc.title}</span>
                  </div>
                  <Badge className={INCIDENT_STATUS_STYLES[inc.status].badge}>
                    {INCIDENT_STATUS_STYLES[inc.status].label}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
