# SamparkX — Live Demonstration Guide

**Tagline:** Every Incident. Every Responder. One Connected Command.

---

## Architecture Highlights for Academic / Investor Demo

- **Frontend:** React 19 + TypeScript + Tailwind CSS (`http://localhost:5173`)
- **Backend:** Java 25 + Spring Boot (`http://localhost:8080`)
- **Java TCP Socket Server:** `ServerSocket` on port `9090` (`TcpEventServer.java`, `TcpClientSession.java`, `TcpProtocol.java`) using `DataInputStream`, `DataOutputStream`, `ExecutorService`, and newline-delimited JSON (NDJSON) framing
- **Live Browser Updates:** Server-Sent Events (`GET /api/events/stream`) bridged directly from `TcpEventServer.routeEvent()`
- **Database & Auth:** Supabase PostgreSQL + Supabase Auth + Row Level Security (strict organization-level isolation)

---

## Pre-Demo Terminal Setup

Use the automated startup script from `C:\Projects\SamparkX`:

```powershell
.\start-samparkx.ps1
```

Or start manually in two terminals:

**Terminal 1 — Java 25 Backend & TCP Socket Server:**
```powershell
cd C:\Projects\SamparkX\backend
.\mvnw.cmd spring-boot:run
```

**Terminal 2 — React Frontend:**
```powershell
cd C:\Projects\SamparkX\frontend
npm run dev
```

Verify backend health:
```powershell
Invoke-RestMethod http://localhost:8080/api/health
```

---

## 12-Step End-to-End Live Demonstration Sequence

Use two browser sessions (e.g., **Normal Chrome Window** for Administrator, **Incognito Window** for Responder).

1. **Administrator Logs In**
   - Open `http://localhost:5173` in Browser 1 and sign in with your Administrator account.
2. **Administrator Opens Control Room**
   - If you already created an organization, you land directly on `/admin` (**Control Room Command Center**).
   - If creating a fresh organization on `/onboarding`, submit **Create New Organization** — you will be assigned `ADMIN` and redirected automatically to `/admin`.
3. **Administrator Creates an Event**
   - Click **New Event** (or go to **Events** → **Create Event**).
   - Example: `City Operations & Safety Summit 2026`, Venue: `Metro Convention Center`, Status: `ACTIVE`.
4. **Administrator Creates an Incident**
   - Click **Report Incident**.
   - Example: Title `Medical assistance required`, Category `MEDICAL`, Severity `CRITICAL`, Location `West Concourse · Gate 2`.
   - Leave responder unassigned for now (or assign after responder joins).
5. **Administrator Generates an Invitation**
   - Go to **Team & Invites**.
   - Enter the Responder's email address and click **Generate Invite**.
   - Copy the generated 12-character **Invite Code**.
6. **Responder Joins the Organization**
   - Open `http://localhost:5173` in Browser 2 (Incognito).
   - Sign up or log in with the invited Responder email.
   - On `/onboarding`, click **Accept & Join** on the pending invitation (or paste the Invite Code) to join as `RESPONDER`.
7. **Administrator Assigns the Incident**
   - In Browser 1, click the incident row to open details, select the Responder, and click **Dispatch Responder**.
8. **Responder Receives the Assignment Live**
   - In Browser 2, without refreshing, the incident appears under **Pending Assignments** with a live toast notification.
9. **Responder Accepts Assignment**
   - In Browser 2, click **Accept Dispatch**.
10. **Responder Updates Status**
    - Enter an optional progress note (e.g. `Proceeding to West Concourse with medkit`) and click **En Route**, **On Site**, **In Progress**, and finally **Mark Resolved**.
11. **Administrator Sees Live Updates Immediately**
    - In Browser 1, KPIs, incident status badges, and toast notifications update in real time without page refresh.
12. **Activity Log Shows the Complete Sequence**
    - Click the incident (or view **Recent Activity** on `/admin`) to show the persistent chronological audit trail (`INCIDENT_CREATED` → `INCIDENT_ASSIGNED` → `ASSIGNMENT_ACCEPTED` → `STATUS_UPDATED` → `INCIDENT_RESOLVED`).

---

## Java TCP Socket Client Demonstration

In **Team & Invites** or **TCP & Live Stream** (`/admin/network`), copy your **Organization UUID**.

**Terminal 3 — Control Room TCP Client:**
```powershell
java C:\Projects\SamparkX\backend\tcp-demo\ControlRoomClient.java <ORGANIZATION_UUID>
```

**Terminal 4 — Field Responder TCP Client:**
```powershell
java C:\Projects\SamparkX\backend\tcp-demo\ResponderClient.java <ORGANIZATION_UUID>
```

1. Both clients connect via `java.net.Socket` to `127.0.0.1:9090` and send `CLIENT_REGISTER`.
2. In `/admin/network`, click **Refresh Clients** to show both live TCP sockets in the **Connected Java TCP Clients** panel.
3. In Terminal 3 (`control-room>`), type:
   ```text
   create|RX-9001|CRITICAL|Power outage in Hall C
   ```
   Observe Terminal 4 (`ResponderClient`) immediately receive `[DISPATCH / EVENT]` AND Browser 1 (`/admin/network`) display the live NDJSON frame!
4. In Terminal 4 (`responder>`), type:
   ```text
   accept|RX-9001
   status|RX-9001|ON_SITE|Backup generator online
   ```
   Observe Terminal 3 (`ControlRoomClient`) and the browser receive the broadcast immediately.

---

## Troubleshooting

- **"Organization created, but membership could not be loaded":** Ensure `supabase/migrations/002_fix_org_creation_and_rls.sql` has been executed in the Supabase SQL Editor, then refresh `http://localhost:5173`.
- **Stream Offline in UI header:** Verify the Java backend is running on port `8080` (`http://localhost:8080/api/health`).
- **TCP client connection refused:** Verify `TcpEventServer` is listening on port `9090` and no firewall is blocking `127.0.0.1:9090`.
