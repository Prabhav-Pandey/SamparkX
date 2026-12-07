import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Plus,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { useAdminOrgData } from '@/hooks/useAdminOrgData';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { CreateEventModal } from '@/components/admin/CreateEventModal';
import { CreateIncidentModal } from '@/components/admin/CreateIncidentModal';
import { IncidentDetailModal } from '@/components/admin/IncidentDetailModal';
import { INCIDENT_STATUS_STYLES, SEVERITY_STYLES, formatRelativeTime } from '@/lib/utils';
import type { Incident, IncidentSeverity } from '@/types';

export function AdminCommandCenter() {
  const { orgId, events, incidents, members, activityLogs, loading, sseState, reload } =
    useAdminOrgData();

  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [showEventModal, setShowEventModal] = useState(false);
  const [showIncidentModal, setShowIncidentModal] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);

  const responders = useMemo(
    () => members.filter((m) => m.role === 'RESPONDER' || m.role === 'ADMIN'),
    [members]
  );

  const kpis = useMemo(() => {
    const activeIncidents = incidents.filter((i) => !['RESOLVED', 'CLOSED'].includes(i.status)).length;
    const resolvedIncidents = incidents.filter((i) => ['RESOLVED', 'CLOSED'].includes(i.status)).length;
    const pendingAssignments = incidents.filter((i) => i.status === 'REPORTED' || i.status === 'ASSIGNED').length;
    const respondersOnline = members.filter(
      (m) => m.role === 'RESPONDER' && m.profiles?.availability_status === 'ONLINE'
    ).length;

    return {
      totalEvents: events.length,
      activeIncidents,
      respondersOnline,
      pendingAssignments,
      resolvedIncidents,
    };
  }, [events, incidents, members]);

  const severityCounts = useMemo(() => {
    const counts: Record<IncidentSeverity, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
    incidents.forEach((i) => {
      counts[i.severity] = (counts[i.severity] ?? 0) + 1;
    });
    return counts;
  }, [incidents]);

  const filteredIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      const matchesSeverity = severityFilter === 'ALL' || inc.severity === severityFilter;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        inc.title.toLowerCase().includes(q) ||
        inc.incident_code.toLowerCase().includes(q) ||
        inc.location.toLowerCase().includes(q);
      return matchesSeverity && matchesSearch;
    });
  }, [incidents, search, severityFilter]);

  const pendingAcks = useMemo(
    () => incidents.filter((i) => i.status === 'ASSIGNED'),
    [incidents]
  );

  return (
    <DashboardLayout sseState={sseState}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">Control Room Command Center</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Real-time incident dispatch, responder telemetry, and operational oversight
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <Button variant="secondary" size="sm" onClick={() => setShowEventModal(true)}>
              <CalendarDays className="h-3.5 w-3.5" /> New Event
            </Button>
            <Button size="sm" onClick={() => setShowIncidentModal(true)}>
              <Plus className="h-3.5 w-3.5" /> Report Incident
            </Button>
          </div>
        </div>

        {/* KPI Cards */}
        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <KpiCard label="Total Events" value={kpis.totalEvents} icon={CalendarDays} accent="text-indigo-400" />
            <KpiCard label="Active Incidents" value={kpis.activeIncidents} icon={ShieldAlert} accent="text-red-400" />
            <KpiCard label="Responders Online" value={kpis.respondersOnline} icon={Users} accent="text-emerald-400" />
            <KpiCard label="Pending Dispatch" value={kpis.pendingAssignments} icon={Clock} accent="text-amber-400" />
            <KpiCard label="Resolved" value={kpis.resolvedIncidents} icon={CheckCircle2} accent="text-sky-400" />
          </div>
        )}

        {/* Main Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Live Incident Feed (2 cols) */}
          <Card className="xl:col-span-2">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-400" /> Live Incident Feed
              </CardTitle>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search code, title, zone..."
                    className="w-48 rounded-lg border border-slate-700/80 bg-[#0B1020] pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <select
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value)}
                  className="rounded-lg border border-slate-700/80 bg-[#0B1020] px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="ALL">All Severities</option>
                  <option value="CRITICAL">Critical</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </select>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {filteredIncidents.length === 0 ? (
                <EmptyState
                  icon={ShieldAlert}
                  title="No incidents matching filter"
                  description="Create an operational event and report an incident to begin live dispatch."
                  action={
                    <Button size="sm" onClick={() => setShowIncidentModal(true)}>
                      <Plus className="h-3.5 w-3.5" /> Report Incident
                    </Button>
                  }
                />
              ) : (
                filteredIncidents.slice(0, 10).map((inc) => {
                  const sev = SEVERITY_STYLES[inc.severity];
                  const st = INCIDENT_STATUS_STYLES[inc.status];
                  return (
                    <div
                      key={inc.id}
                      onClick={() => setSelectedIncident(inc)}
                      className="group cursor-pointer rounded-xl border border-slate-800/80 bg-[#0B1020]/70 p-3.5 hover:border-indigo-500/40 hover:bg-[#182235]/60 transition-all"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-xs font-semibold text-indigo-300">
                            {inc.incident_code}
                          </span>
                          <span className="truncate text-sm font-medium text-slate-100 group-hover:text-white">
                            {inc.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge className={sev.badge} dotColor={sev.dot}>
                            {sev.label}
                          </Badge>
                          <Badge className={st.badge}>{st.label}</Badge>
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>
                          {inc.location} · {inc.events?.name ?? 'Event'}
                        </span>
                        <span>
                          {inc.responder ? `Assigned: ${inc.responder.full_name}` : 'Unassigned'} ·{' '}
                          {formatRelativeTime(inc.updated_at)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Right Column: Severity Distribution + Responders + Activity */}
          <div className="space-y-6">
            {/* Severity Distribution */}
            <Card>
              <CardHeader>
                <CardTitle>Incident Severity Distribution</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as IncidentSeverity[]).map((sev) => {
                  const count = severityCounts[sev];
                  const pct = incidents.length > 0 ? Math.round((count / incidents.length) * 100) : 0;
                  const style = SEVERITY_STYLES[sev];
                  return (
                    <div key={sev} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-medium">{style.label}</span>
                        <span className="font-mono text-slate-400">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${style.dot} transition-all duration-300`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Pending Acknowledgements */}
            <Card>
              <CardHeader>
                <CardTitle>Pending Acknowledgements ({pendingAcks.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {pendingAcks.length === 0 ? (
                  <p className="text-xs text-slate-500">All dispatched assignments acknowledged.</p>
                ) : (
                  pendingAcks.slice(0, 4).map((inc) => (
                    <div
                      key={inc.id}
                      onClick={() => setSelectedIncident(inc)}
                      className="cursor-pointer rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs hover:border-amber-500/40"
                    >
                      <div className="flex justify-between font-medium text-amber-300">
                        <span className="font-mono">{inc.incident_code}</span>
                        <span>{inc.responder?.full_name ?? 'Responder'}</span>
                      </div>
                      <p className="truncate text-slate-400 mt-0.5">{inc.title}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Responder Availability */}
            <Card>
              <CardHeader>
                <CardTitle>Responder Availability</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {members.filter((m) => m.role === 'RESPONDER').length === 0 ? (
                  <p className="text-xs text-slate-500">No responders joined yet. Invite responders in Team.</p>
                ) : (
                  members
                    .filter((m) => m.role === 'RESPONDER')
                    .map((m) => {
                      const status = m.profiles?.availability_status ?? 'ONLINE';
                      return (
                        <div key={m.id} className="flex items-center justify-between text-xs">
                          <span className="text-slate-200 font-medium truncate">
                            {m.profiles?.full_name ?? m.profiles?.email}
                          </span>
                          <Badge
                            className={
                              status === 'ONLINE'
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                : status === 'BUSY'
                                ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                                : 'border-slate-700 bg-slate-800 text-slate-400'
                            }
                          >
                            {status}
                          </Badge>
                        </div>
                      );
                    })
                )}
              </CardContent>
            </Card>

            {/* Recent Activity Timeline */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-indigo-400" /> Recent Activity
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 max-h-72 overflow-y-auto">
                {activityLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">No activity recorded yet.</p>
                ) : (
                  activityLogs.slice(0, 8).map((log) => (
                    <div key={log.id} className="flex items-start gap-2.5 text-xs">
                      <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-indigo-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-slate-200">{log.message}</p>
                        <p className="text-[11px] text-slate-500">{formatRelativeTime(log.created_at)}</p>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {orgId && (
        <>
          <CreateEventModal
            open={showEventModal}
            onClose={() => setShowEventModal(false)}
            orgId={orgId}
            onSaved={reload}
          />
          <CreateIncidentModal
            open={showIncidentModal}
            onClose={() => setShowIncidentModal(false)}
            orgId={orgId}
            events={events}
            responders={responders}
            onCreated={reload}
          />
          <IncidentDetailModal
            incident={selectedIncident}
            onClose={() => setSelectedIncident(null)}
            responders={responders}
            onUpdated={reload}
          />
        </>
      )}
    </DashboardLayout>
  );
}

function KpiCard({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: number;
  icon: typeof Activity;
  accent: string;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-400">{label}</span>
        <Icon className={`h-4 w-4 ${accent}`} />
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight text-white">{value}</p>
    </Card>
  );
}
