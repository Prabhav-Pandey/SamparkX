import { CalendarDays, MapPin } from 'lucide-react';
import { useResponderData } from '@/hooks/useResponderData';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { EVENT_STATUS_STYLES, formatDateTime } from '@/lib/utils';

export function ResponderEventsPage() {
  const { events, sseState } = useResponderData();

  return (
    <DashboardLayout sseState={sseState}>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-white">Operational Events</h1>
          <p className="text-xs text-slate-400 mt-0.5">Active and upcoming operations in your organization</p>
        </div>

        {events.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No events scheduled"
            description="Events created by your Control Room administrator will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {events.map((ev) => {
              const style = EVENT_STATUS_STYLES[ev.status];
              return (
                <Card key={ev.id}>
                  <CardContent className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-white">{ev.name}</h3>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                          <MapPin className="h-3.5 w-3.5 text-indigo-400" /> {ev.venue}
                        </p>
                      </div>
                      <Badge className={style.badge}>{style.label}</Badge>
                    </div>
                    {ev.description && <p className="text-xs text-slate-300">{ev.description}</p>}
                    <p className="text-[11px] text-slate-400 border-t border-slate-800/80 pt-2">
                      {formatDateTime(ev.starts_at)} — {formatDateTime(ev.ends_at)}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
