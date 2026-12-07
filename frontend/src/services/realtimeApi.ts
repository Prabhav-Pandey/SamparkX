import type { TcpClientInfo, TcpEventMessage } from '@/types';

const API_BASE = (import.meta.env.VITE_BACKEND_URL as string | undefined) || '';

export interface PublishEventPayload {
  type:
    | 'INCIDENT_CREATED'
    | 'INCIDENT_ASSIGNED'
    | 'ASSIGNMENT_ACCEPTED'
    | 'STATUS_UPDATED'
    | 'INCIDENT_RESOLVED'
    | 'EVENT_UPDATED';
  organizationId: string;
  eventId?: string;
  incidentId?: string;
  incidentCode?: string;
  title?: string;
  severity?: string;
  status?: string;
  responderId?: string;
  responderName?: string;
  message?: string;
  metadata?: Record<string, unknown>;
}

export async function publishLiveEvent(accessToken: string, payload: PublishEventPayload): Promise<void> {
  try {
    const res = await fetch(`${API_BASE}/api/events/publish`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      console.warn('Backend event publish returned status', res.status);
    }
  } catch (err) {
    // Do not block database-persisted workflow if Java backend is offline during UI-only testing
    console.warn('Could not reach Java backend for live TCP/SSE broadcast:', err);
  }
}

export async function fetchTcpClients(accessToken: string, organizationId: string): Promise<TcpClientInfo[]> {
  try {
    const res = await fetch(`${API_BASE}/api/tcp/clients?organizationId=${encodeURIComponent(organizationId)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return [];
    return (await res.json()) as TcpClientInfo[];
  } catch {
    return [];
  }
}

export type SseConnectionState = 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'DISCONNECTED';

const EVENT_TYPES = [
  'SSE_CONNECTED',
  'CLIENT_CONNECTED',
  'CLIENT_DISCONNECTED',
  'INCIDENT_CREATED',
  'INCIDENT_ASSIGNED',
  'ASSIGNMENT_ACCEPTED',
  'STATUS_UPDATED',
  'INCIDENT_RESOLVED',
  'EVENT_UPDATED',
];

export function subscribeToOrgEvents(
  organizationId: string,
  accessToken: string,
  onEvent: (event: TcpEventMessage) => void,
  onStateChange: (state: SseConnectionState) => void
): () => void {
  let source: EventSource | null = null;
  let retryTimeout: number | null = null;
  let closed = false;
  let attempt = 0;

  const connect = () => {
    if (closed) return;
    onStateChange(attempt === 0 ? 'CONNECTING' : 'RECONNECTING');

    const url = `${API_BASE}/api/events/stream?organizationId=${encodeURIComponent(
      organizationId
    )}&token=${encodeURIComponent(accessToken)}`;

    source = new EventSource(url);

    source.onopen = () => {
      attempt = 0;
      onStateChange('CONNECTED');
    };

    EVENT_TYPES.forEach((eventType) => {
      source?.addEventListener(eventType, (e: MessageEvent) => {
        try {
          const parsed = JSON.parse(e.data) as TcpEventMessage;
          onEvent(parsed);
        } catch {
          // Ignore malformed event payloads
        }
      });
    });

    source.onerror = () => {
      source?.close();
      source = null;
      if (closed) return;
      attempt += 1;
      onStateChange('RECONNECTING');
      const delayMs = Math.min(15000, 1000 * Math.pow(2, Math.min(attempt, 4)));
      retryTimeout = window.setTimeout(connect, delayMs);
    };
  };

  connect();

  return () => {
    closed = true;
    if (retryTimeout !== null) {
      window.clearTimeout(retryTimeout);
    }
    source?.close();
    onStateChange('DISCONNECTED');
  };
}
