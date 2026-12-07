# SamparkX — System & Network Architecture

## 1. High-Level Architecture

SamparkX is a multi-organization, real-time emergency and operations coordination platform built around four decoupled layers:

```text
+-----------------------------------------------------------------------+
|                        React + TypeScript SPA                         |
|   Control Room (Admin)  |  Field Operations (Responder)  |  SSE Hook  |
+--------------------+----------------------------------+---------------+
                     | Supabase JS SDK (HTTPS + RLS)    ^ SSE (/api/events/stream)
                     v                                  | REST (/api/events/publish)
+--------------------+------------------+   +-----------+---------------+
|         Supabase PostgreSQL           |   |  Java 25 + Spring Boot    |
|  Auth (JWT) | 9 Tables | RLS | RPCs   |<--|  SupabaseAuthService      |
+---------------------------------------+   |  SseBroadcastService      |
                                            |  TcpEventServer (9090)    |
                                            +-----------+---------------+
                                                        ^
                                        Java TCP Socket | NDJSON (\n-framed)
                                                        v
                                            +-----------+---------------+
                                            |  ControlRoomClient.java   |
                                            |  ResponderClient.java     |
                                            +---------------------------+
```

---

## 2. Frontend Architecture (`frontend/src/`)

- **Routing & Role Guarding (`App.tsx`):**
  - `/auth` — Sign in, sign up, password reset (`AuthPage.tsx`).
  - `/onboarding` — Create organization or accept responder invitation (`OnboardingPage.tsx`).
  - `/admin/*` — Protected by `AdminRoute` (`AdminCommandCenter`, `AdminEventsPage`, `AdminIncidentsPage`, `AdminTeamPage`, `AdminNetworkPage`).
  - `/responder/*` — Protected by `ResponderRoute` (`ResponderDashboard`, `ResponderEventsPage`, `ResponderHistoryPage`).
- **State & Auth (`contexts/AuthContext.tsx`):**
  - Persists Supabase session, loads `profiles`, active `organization_members` (joined with `organizations`), and pending `organization_invitations`.
  - Stores `samparkx_active_org_id` in `localStorage` to survive browser refreshes.
- **Real-Time Client (`services/realtimeApi.ts`, `hooks/useOrgRealtime.ts`):**
  - Opens an authenticated `EventSource` to `/api/events/stream?organizationId=...&token=...` with exponential-backoff reconnection.
  - Publishes live events via `POST /api/events/publish` immediately after Supabase mutations.

---

## 3. Java 25 Backend & TCP Socket Server (`backend/src/main/java/com/samparkx/`)

- **`TcpEventServer` (Port `9090`):**
  - Opens `java.net.ServerSocket(tcpPort)` and runs a dedicated acceptor thread calling `serverSocket.accept()`.
  - Submits each accepted `java.net.Socket` to `TcpClientSession` on an `ExecutorService` thread pool.
  - Maintains a thread-safe `ConcurrentHashMap<String, TcpClientSession>` registry.
- **`TcpProtocol` (Framing):**
  - Uses Newline-Delimited JSON (NDJSON) over `DataInputStream` / `DataOutputStream` so partial TCP reads are reassembled cleanly until `\n` (64 KB frame limit).
- **`TcpClientSession`:**
  - Enforces `CLIENT_REGISTER` handshake with `clientId`, `organizationId`, `role` (`ADMIN` / `RESPONDER`), and `authToken` (validated against Supabase JWT + org membership or `samparkx.tcp.shared-secret`).
  - Handles malformed JSON with an `ERROR` frame and cleans up disconnected sockets in `finally`.
- **Event Routing & Isolation (`routeEvent`):**
  - Broadcasts TCP frames **only** to registered TCP clients matching `organizationId`.
  - Simultaneously forwards the event to `SseBroadcastService.broadcastToOrganization(orgId, event)`.
- **SSE Authorization (`SseBroadcastService`):**
  - `ADMIN` subscribers receive all events in their organization.
  - `RESPONDER` subscribers receive connection/event updates and incident events where they are the assigned responder or actor.

---

## 4. Supabase Database & RLS (`supabase/migrations/`)

- **Core Tables:** `profiles`, `organizations`, `organization_members`, `organization_invitations`, `events`, `incidents`, `incident_assignments`, `incident_activity_logs`, `notifications`.
- **Security:**
  - Row Level Security enabled on all 9 tables.
  - `create_organization_with_admin` (`SECURITY DEFINER`) atomically ensures profile existence, recovers or creates the organization, and upserts the `ADMIN` membership.
  - `accept_invitation` (`SECURITY DEFINER`) validates invitation code, expiration, and authenticated user email before granting `RESPONDER` membership.
  - `incident_activity_logs` is append-only for application users.
