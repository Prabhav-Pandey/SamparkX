import { Activity } from 'lucide-react';
import { useResponderData } from '@/hooks/useResponderData';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatRelativeTime } from '@/lib/utils';

export function ResponderHistoryPage() {
  const { activityLogs, sseState } = useResponderData();

  return (
    <DashboardLayout sseState={sseState}>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-white">Field Activity History</h1>
          <p className="text-xs text-slate-400 mt-0.5">Audit trail for your assigned incidents</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-indigo-400" /> Activity Log
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {activityLogs.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="No activity yet"
                description="Status updates and dispatch acknowledgements will be logged here."
              />
            ) : (
              activityLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-start gap-3 rounded-lg border border-slate-800/80 bg-[#0B1020]/70 p-3 text-xs"
                >
                  <span className="mt-1.5 h-2 w-2 rounded-full bg-indigo-400 shrink-0" />
                  <div className="flex-1">
                    <p className="text-slate-200">{log.message}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {log.incident?.incident_code ?? ''} · {formatRelativeTime(log.created_at)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
