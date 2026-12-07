import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, ShieldAlert } from 'lucide-react';
import { useAdminOrgData } from '@/hooks/useAdminOrgData';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { CreateIncidentModal } from '@/components/admin/CreateIncidentModal';
import { IncidentDetailModal } from '@/components/admin/IncidentDetailModal';
import { INCIDENT_STATUS_STYLES, SEVERITY_STYLES, formatRelativeTime } from '@/lib/utils';
import type { Incident } from '@/types';

export function AdminIncidentsPage() {
  const { orgId, events, incidents, members, sseState, reload } = useAdminOrgData();
  const [searchParams, setSearchParams] = useSearchParams();
  const eventFilter = searchParams.get('event') ?? 'ALL';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showCreate, setShowCreate] = useState(false);
  const [selected, setSelected] = useState<Incident | null>(null);

  const responders = useMemo(
    () => members.filter((m) => m.role === 'RESPONDER' || m.role === 'ADMIN'),
    [members]
  );

  const filtered = useMemo(() => {
    return incidents.filter((inc) => {
      const okEvent = eventFilter === 'ALL' || inc.event_id === eventFilter;
      const okStatus = statusFilter === 'ALL' || inc.status === statusFilter;
      const q = search.trim().toLowerCase();
      const okSearch =
        !q ||
        inc.title.toLowerCase().includes(q) ||
        inc.incident_code.toLowerCase().includes(q) ||
        inc.location.toLowerCase().includes(q);
      return okEvent && okStatus && okSearch;
    });
  }, [incidents, search, statusFilter, eventFilter]);

  return (
    <DashboardLayout sseState={sseState}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-white">Incident Dispatch &amp; Tracking</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Create incidents, assign field responders, and monitor resolution progress
            </p>
          </div>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus className="h-3.5 w-3.5" /> Report Incident
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by code, title, or location..."
              className="w-full rounded-lg border border-slate-700/80 bg-[#111827] pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <select
            value={eventFilter}
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'ALL') {
                searchParams.delete('event');
              } else {
                searchParams.set('event', val);
              }
              setSearchParams(searchParams);
            }}
            className="rounded-lg border border-slate-700/80 bg-[#111827] px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
          >
            <option value="ALL">All Events</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-700/80 bg-[#111827] px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="REPORTED">Reported</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="ACCEPTED">Accepted</option>
            <option value="EN_ROUTE">En Route</option>
            <option value="ON_SITE">On Site</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={ShieldAlert}
            title="No incidents found"
            description="Report a new incident or adjust your status/search filters."
            action={
              <Button size="sm" onClick={() => setShowCreate(true)}>
                <Plus className="h-3.5 w-3.5" /> Report Incident
              </Button>
            }
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#0E1528] text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Incident</th>
                    <th className="px-4 py-3">Severity</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Responder</th>
                    <th className="px-4 py-3">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filtered.map((inc) => {
                    const sev = SEVERITY_STYLES[inc.severity];
                    const st = INCIDENT_STATUS_STYLES[inc.status];
                    return (
                      <tr
                        key={inc.id}
                        onClick={() => setSelected(inc)}
                        className="cursor-pointer hover:bg-[#182235]/60 transition-colors"
                      >
                        <td className="px-4 py-3 font-mono font-semibold text-indigo-300">{inc.incident_code}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-100">{inc.title}</p>
                          <p className="text-[11px] text-slate-400">{inc.location}</p>
                        </td>
                        <td className="px-4 py-3">
                          <Badge className={sev.badge} dotColor={sev.dot}>
                            {sev.label}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge className={st.badge}>{st.label}</Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-300">
                          {inc.responder?.full_name ?? <span className="text-slate-500">Unassigned</span>}
                        </td>
                        <td className="px-4 py-3 text-slate-400">{formatRelativeTime(inc.updated_at)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      {orgId && (
        <>
          <CreateIncidentModal
            open={showCreate}
            onClose={() => setShowCreate(false)}
            orgId={orgId}
            events={events}
            responders={responders}
            onCreated={reload}
          />
          <IncidentDetailModal
            incident={selected}
            onClose={() => setSelected(null)}
            responders={responders}
            onUpdated={reload}
          />
        </>
      )}
    </DashboardLayout>
  );
}
