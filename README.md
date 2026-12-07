# SamparkX

**Every Incident. Every Responder. One Connected Command.**

SamparkX is a multi-organization, real-time emergency and operations coordination SaaS platform built with **React + TypeScript + Tailwind CSS**, **Java 25 + Spring Boot**, **real Java TCP Socket Programming (`ServerSocket` / `Socket`)**, **Server-Sent Events (SSE)**, and **Supabase PostgreSQL + Auth + Row Level Security**.

---

## Architecture Overview

- **Frontend (`frontend/`)**: React 19, Vite, TypeScript, Tailwind CSS, Lucide icons, Supabase JS SDK.
  - **Control Room (Admin)** dashboard: KPI metrics, live incident feed, severity distribution, event management, responder invitations, and TCP/SSE network inspector.
  - **Field Operations (Responder)** dashboard: availability status, pending dispatch accept/decline, rapid field status updates (`EN_ROUTE` → `ON_SITE` → `IN_PROGRESS` → `RESOLVED`), and activity history.
- **Backend (`backend/`)**: Java 25 + Spring Boot 3.5.7.
  - **Java TCP Event Server (`TcpEventServer`)** on port `9090` using `ServerSocket`, `Socket`, `accept()`, `DataInputStream`, `DataOutputStream`, `ExecutorService`, and newline-delimited JSON (NDJSON) framing.
  - **REST + SSE Bridge (`EventStreamController`, `SseBroadcastService`)** on port `8080` authenticating Supabase JWTs and streaming organization-isolated live updates to browsers.
- **Java TCP Demo Clients (`backend/tcp-demo/`)**:
  - `ControlRoomClient.java`
  - `ResponderClient.java`
- **Database (`supabase/`)**:
  - `migrations/001_initial_schema.sql`: 9 tables with UUID PKs, indexes, triggers, RPCs, and strict Row Level Security.
  - `seed.sql`: repeatable demo organization, event, and incidents.

---

## 1. Database Setup (Supabase)

1. Open your Supabase project SQL Editor.
2. Run [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql).
3. *(Optional Demo Seed)* Sign up two real accounts in your app (or Supabase Auth):
   - `admin@samparkx.demo`
   - `responder@samparkx.demo`
   Then run [`supabase/seed.sql`](supabase/seed.sql) in the SQL Editor.

---

## 2. Running the Java 25 Backend & TCP Server

From `C:\Projects\SamparkX\backend`:

```powershell
.\mvnw.cmd spring-boot:run
```

This starts:
- REST API & SSE server on `http://localhost:8080`
- Java TCP Socket Server on `127.0.0.1:9090`

---

## 3. Running the React Frontend

From `C:\Projects\SamparkX\frontend`:

```powershell
npm install
npm run dev
```

Open `http://localhost:5173`. (Vite automatically reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the root `.env.local`.)

---

## 4. Running the Java TCP Client Demonstration

With the backend running, open two separate terminals and pass your Organization UUID (visible in **Team & Invites** or **TCP & Live Stream**):

**Terminal 1 — Control Room TCP Client:**
```powershell
java backend/tcp-demo/ControlRoomClient.java <ORGANIZATION_UUID>
```

**Terminal 2 — Field Responder TCP Client:**
```powershell
java backend/tcp-demo/ResponderClient.java <ORGANIZATION_UUID>
```

Both clients connect via `java.net.Socket`, register with `CLIENT_REGISTER`, exchange framed NDJSON messages (`INCIDENT_CREATED`, `INCIDENT_ASSIGNED`, `ASSIGNMENT_ACCEPTED`, `STATUS_UPDATED`, `INCIDENT_RESOLVED`), and broadcast live to connected browsers via SSE.

---

## 5. Git & GitHub Push Commands

```powershell
git status
git add .
git commit -m "Implement SamparkX full-stack platform with Java TCP socket server"
git push -u origin main
```
