import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Edit2, MapPin, Plus, ShieldAlert } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAdminOrgData } from '@/hooks/useAdminOrgData';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { CreateEventModal } from '@/components/admin/CreateEventModal';
import { EVENT_STATUS_STYLES, formatDateTime } from '@/lib/utils';
import { useToast } from '@/components/ui/Toast';
import type { EventStatus, OperationalEvent } from '@/types';

export function AdminEventsPage() {
  const { orgId, events, incidents, sseState, reload } = useAdminOrgData();
  const { toast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<OperationalEvent | null>(null);

  const updateEventStatus = async (ev: OperationalEvent, status: EventStatus) => {
    const { error } = await supabase.from('events').update({ status }).eq('id', ev.id);
    if (error) {
      toast({ title: 'Update failed', description: error.message, variant: 'error' });
      return;
    }
    toast({ title: `Event marked ${status}`, variant: 'success' });
    reload();
  };

  return (
    <DashboardLayout sseState={sseState}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-white">Operational Events</h1>
            <p className="text-xs text-slate-400 mt-0.5">Manage venues, active operations, and event lifecycles</p>
          </div>
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" /> Create Event
          </Button>
        </div>

        {events.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No events created yet"
            description="Create your first operational event to organize incidents and responder deployments."
            action={
              <Button size="sm" onClick={() => setModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Create Event
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {events.map((ev) => {
              const style = EVENT_STATUS_STYLES[ev.status];
              const evIncidents = incidents.filter((i) => i.event_id === ev.id);
              return (
                <Card key={ev.id}>
                  <CardContent className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-semibold text-white">{ev.name}</h3>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                          <MapPin className="h-3.5 w-3.5 text-indigo-400" /> {ev.venue}
                        </p>
                      </div>
                      <Badge className={style.badge}>{style.label}</Badge>
                    </div>

                    {ev.description && <p className="text-xs text-slate-300">{ev.description}</p>}

                    <div className="flex items-center justify-between text-[11px] text-slate-400 border-t border-slate-800/80 pt-3">
                      <span>
                        {formatDateTime(ev.starts_at)} — {formatDateTime(ev.ends_at)}
                      </span>
                      <span className="font-mono text-indigo-300">{evIncidents.length} incidents</span>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditing(ev);
                          setModalOpen(true);
                        }}
                      >
                        <Edit2 className="h-3 w-3" /> Edit
                      </Button>
                      {ev.status === 'PLANNED' && (
                        <Button size="sm" variant="success" onClick={() => updateEventStatus(ev, 'ACTIVE')}>
                          Activate
                        </Button>
                      )}
                      {ev.status === 'ACTIVE' && (
                        <Button size="sm" variant="ghost" onClick={() => updateEventStatus(ev, 'COMPLETED')}>
                          Mark Completed
                        </Button>
                      )}
                      <Link
                        to={`/admin/incidents?event=${ev.id}`}
                        className="ml-auto inline-flex items-center gap-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" /> View Incidents
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {orgId && (
        <CreateEventModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          orgId={orgId}
          editingEvent={editing}
          onSaved={reload}
        />
      )}
    </DashboardLayout>
  );
}
