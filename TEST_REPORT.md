# SamparkX — Engineering Test & Verification Report

**Date:** 2026-12-07  
**Environment:** Windows 11 · Java 25.0.5.1 LTS · Maven 3.10.2 · Node.js 26.7.0 · npm 11.19.0

---

## 1. Automated Tests & Builds Executed

| Check | Command | Result | Scope |
|---|---|---|---|
| Backend Compilation & Tests | `cd backend; .\mvnw.cmd test` | **PASS (2/2 tests)** | `TcpProtocolTest` (NDJSON framing) + `TcpEventServerIntegrationTest` (real `ServerSocket`, 3 concurrent `Socket` clients, `CLIENT_REGISTER`, `INCIDENT_CREATED` broadcast, cross-org isolation, clean disconnect) |
| Java TCP Demo Clients | `javac -d %TEMP% backend\tcp-demo\ControlRoomClient.java backend\tcp-demo\ResponderClient.java` | **PASS** | Both standalone Java 25 socket clients compile cleanly |
| Frontend TypeScript Check | `cd frontend; npm run lint` | **PASS** | `tsc --noEmit` with zero errors |
| Frontend Production Build | `cd frontend; npm run build` | **PASS** | `tsc -b && vite build` produced production bundle in `frontend/dist/` |

---

## 2. Bugs Discovered & Fixed During Audit

1. **Organization Creation / Membership Visibility Blocker (`AuthContext.tsx`, `OnboardingPage.tsx`, `002_fix_org_creation_and_rls.sql`):**
   - *Cause:* `AuthContext.loadUserData()` logged `memberRes.error` but returned `[]`, masking real Supabase/RLS errors behind `"Organization created, but membership could not be loaded."` Additionally, `organization_members` `SELECT` relied only on `is_org_member()`, `organizations` `SELECT` lacked `created_by = auth.uid()`, and `create_organization_with_admin` was not idempotent.
   - *Fix:* Created non-destructive `supabase/migrations/002_fix_org_creation_and_rls.sql`, updated `AuthContext` to throw real Supabase errors, and updated `OnboardingPage` to verify membership and avoid duplicate organization creation.
2. **Maven Wrapper (`backend/mvnw.cmd`):**
   - *Cause:* Attempted to download Maven 3.9.9 even when Maven 3.10.2 was installed at `%USERPROFILE%\tools\apache-maven-3.10.2`.
   - *Fix:* Added `%USERPROFILE%\tools\apache-maven-3.10.2\bin\mvn.cmd` detection before download fallback.
3. **Frontend Build & Type Definitions (`vite-env.d.ts`, `vite.config.ts`):**
   - *Cause:* Missing `vite/client` reference for `import.meta.env` and Node `path` import without `@types/node` under `tsc -b`.
   - *Fix:* Added `frontend/src/vite-env.d.ts` and updated `vite.config.ts` alias to `'/src'`.
4. **TCP Malformed JSON Resilience (`TcpClientSession.java`):**
   - *Fix:* Caught `JsonProcessingException` in the socket read loop so malformed frames return an `ERROR` frame without dropping the TCP connection.

---

## 3. Remaining External / Manual Verification

- **Supabase SQL Migration `002_fix_org_creation_and_rls.sql`:** Must be executed in the Supabase Dashboard SQL Editor (no direct DB admin credentials are stored in the repo).
- **Interactive Browser E2E Walkthrough:** Requires signing in with two real Supabase Auth accounts (Admin + Responder) at `http://localhost:5173`.
