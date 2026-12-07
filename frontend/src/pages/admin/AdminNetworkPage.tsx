import { Copy, RefreshCw, Terminal, Wifi } from 'lucide-react';
import { useAdminOrgData } from '@/hooks/useAdminOrgData';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';

export function AdminNetworkPage() {
  const { orgId, tcpClients, sseState, liveEvents, reload } = useAdminOrgData();
  const { toast } = useToast();

  const controlCmd = `java backend/tcp-demo/ControlRoomClient.java ${orgId ?? '<ORG_ID>'}`;
  const responderCmd = `java backend/tcp-demo/ResponderClient.java ${orgId ?? '<ORG_ID>'}`;

  const copyText = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: 'Command copied to clipboard', variant: 'success' });
  };

  return (
    <DashboardLayout sseState={sseState}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-white">Java TCP Socket Server &amp; SSE Stream</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Inspect active TCP Socket connections (port 9090) and live NDJSON event broadcasts
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={reload}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh Clients
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Active TCP Clients */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wifi className="h-4 w-4 text-emerald-400" /> Connected Java TCP Clients ({tcpClients.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {tcpClients.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No Java TCP CLI clients currently connected for this organization. Launch one using the commands on
                  the right.
                </p>
              ) : (
                tcpClients.map((client) => (
                  <div
                    key={client.clientId}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B1020] px-3 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-mono font-semibold text-indigo-300">{client.clientId}</p>
                      <p className="text-[11px] text-slate-400">{client.remoteAddress}</p>
                    </div>
                    <Badge className="border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
                      {client.role}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* CLI Launch Commands */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-indigo-400" /> TCP Client Demonstration Commands
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="text-xs text-slate-400 mb-1.5">1. Control Room TCP Client (Terminal 1):</p>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B1020] px-3 py-2 font-mono text-[11px] text-emerald-300">
                  <span className="truncate">{controlCmd}</span>
                  <button onClick={() => copyText(controlCmd)} className="text-slate-400 hover:text-white shrink-0">
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-400 mb-1.5">2. Field Responder TCP Client (Terminal 2):</p>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B1020] px-3 py-2 font-mono text-[11px] text-sky-300">
                  <span className="truncate">{responderCmd}</span>
                  <button onClick={() => copyText(responderCmd)} className="text-slate-400 hover:text-white shrink-0">
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Live Wire Frame Log */}
        <Card>
          <CardHeader>
            <CardTitle>Live Event Stream (TCP + SSE Wire Frames)</CardTitle>
          </CardHeader>
          <CardContent>
            {liveEvents.length === 0 ? (
              <p className="text-xs text-slate-500">
                Waiting for live events... Create an incident, update status, or send a frame from a Java TCP client.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto font-mono text-[11px]">
                {liveEvents.map((ev, idx) => (
                  <div key={idx} className="rounded-lg border border-slate-800 bg-[#0B1020] p-2.5 text-slate-300">
                    <span className="text-indigo-400">[{ev.type}]</span>{' '}
                    <span className="text-slate-500">{ev.timestamp}</span> — {JSON.stringify(ev)}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
