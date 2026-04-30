# AI Handoff & Project Documentation

**🛑 CRITICAL INSTRUCTION FOR ALL AI AGENTS 🛑**
**YOU MUST UPDATE THIS README EVERY TIME YOU UPDATE THE CODE.** Always keep the "Current State" and "Yet To Do" sections accurately reflecting the real-time state of the repository.

---

## 1. What the Project Is
The **Intelligent Health Monitoring and Risk Prediction System** is a 3-tier clinical platform designed to bridge the gap between patient monitoring and doctor evaluations. 

It handles:
- **Vital Monitoring & Risk Prediction:** Patients log daily vitals (heart rate, sleep, activity), and an ML model predicts their health risk level.
- **Medication Tracking:** A cron-scheduled reminder system tracks "taken", "missed", and "pending" doses, automatically calculating adherence scores.
- **Blood Report Analysis:** Compares user-inputted blood metrics against WHO standards, calculates severity, and detects multi-factor risks (e.g., cardiac risk).
- **Doctor Report Writer:** Generates a professional 5-section clinical report based on symptoms and vitals.
- **Doctor-Patient Linking:** Doctors can link patients via email, allowing them to view a dashboard with their patients' health history, alerts, and medication adherence.

## 2. Where We Currently Are
The MVP expansion to a full clinical platform has just been completed. The system is functional across all three tiers:
- **Security:** We have successfully migrated to `bcryptjs` for password hashing and implemented strictly protected routes via JWT and Role-Based Access Control (`restrictTo` middleware).
- **Security Hardening (latest):** Critical authorization leaks on reports and alerts have now been tightened in the backend controllers. Single-report access is restricted to the owning patient or a linked doctor, alert feeds are patient-scoped for patients/caregivers and linked-patient scoped for doctors, and doctors can no longer resolve alerts outside their patient list.
- **Quality Gate Stabilization (latest):** Frontend lint now passes cleanly after removing stale React imports, fixing effect-driven state patterns, and cleaning a few text/encoding rough edges. Backend tests now run successfully with a stable Jest setup plus a `crypto.randomUUID()`-based request ID path instead of the ESM-only `uuid` import, and ML tests now pass with the current FastAPI root response, explicit test import bootstrapping, and DataFrame-based prediction inputs that avoid sklearn feature-name warnings.
- **Configuration Hardening (latest):** ML service access is no longer hardcoded in backend controllers. A shared backend config module now loads `.env` values, centralizes `ML_SERVICE_URL` and `ML_TIMEOUT_MS`, and all health-risk, blood-analysis, and report-summarization ML calls now go through shared service helpers with timeout-aware fallback behavior instead of inline local URLs.
- **Doctor Dashboard Query Optimization (latest):** The doctor patient-list API no longer performs per-patient health, alert, and blood-report lookups. It now loads linked patients once, then uses batched MongoDB aggregations to fetch latest health status, active alert counts, and latest blood risk across the whole patient set, which keeps dashboard latency far more stable as patient counts grow.
- **Web Push Reminder Delivery (latest):** Reminder delivery is no longer limited to in-app polling. The backend now stores browser push subscriptions, exposes protected notification subscription APIs, and dispatches Web Push payloads when reminder alerts are created so medication reminders, missed doses, and health check alerts can reach users in the background through a service worker. Same-time medication reminders are grouped into a single patient-facing notification to reduce alert spam while adherence logs still stay per-medication.
- **Observability Upgrade (latest):** Backend logging is now structured into JSON log channels for API requests, errors, ML/prediction events, user actions, and system events. Every request carries a `requestId`, controller-level actions like registration, medication updates, dose completion, and doctor-patient linking now emit traceable action logs, and background systems such as reminders, alert creation, push delivery, and database connection state also write structured debugging records to the backend `logs/` directory.
- **Alert Creation Unification (latest):** Critical alert entry points now route through `createAlertIfNotExists` so alert creation behavior is consistent and browser push dispatch is triggered through one service path. This now covers SOS alerts, high-risk health-check alerts, and high-risk blood-report alerts, with dedupe keys applied for repeated slot/report events.
- **Caregiver Route Lockdown + Practical Reminders (latest):** The frontend patient dashboard route now excludes caregiver access until dedicated caregiver APIs/UI are implemented. Frontend API base URL is now environment-driven via `VITE_API_BASE_URL` with a localhost default fallback. Medication reminders are now timezone-aware per user instead of server-time matching, so scheduled doses trigger using each patient timezone. A backend integration test now validates reminder cycle -> alert creation -> mocked push dispatch for CI stability.
- **Health Slot Submission UX/Controller Fix (latest):** Patient health logging now allows explicitly choosing a pending daily slot (morning/evening) from the dashboard form instead of being locked to the computed current slot only. Backend health submission now accepts an optional `logSlot` and validates duplicate/slot timing safely, preventing accidental double submissions while unblocking evening check-ins in real-world usage.
- **Timezone Self-Service Fix (latest):** Patients can now update timezone and daily health-log schedule from Profile using a real backend endpoint (`PATCH /api/users/me-settings`) instead of a placeholder save button. This prevents false “submit after 21:00 UTC” blocks for users whose account was left on UTC while they operate in a local timezone.
- **Timezone Validation Hardening (latest):** Invalid timezone values (for example `Kolkata` instead of `Asia/Kolkata`) no longer crash health summary or scheduler flows. Backend now normalizes/validates timezone input on register/profile update and safely resolves unknown values to `UTC` at runtime, with support for common aliases.
- **Frontend Chart Stability Fix (latest):** The dashboard health trend chart no longer emits Recharts negative width/height warnings on initial render or constrained layouts. The chart container now uses explicit chart-area height plus `min-w-0` safeguards so responsive measurement always resolves to valid dimensions.
- **Doctor Report Workflow Refactor (latest):** Report generation is now doctor-only and embedded inside the Doctor Dashboard via a dedicated report writer component with required linked-patient selection. Backend report creation now validates doctor ownership of the selected patient, stores reports against the patient record, and tags the generating doctor. Patient dashboards now show a `My Reports` list/detail experience with back navigation instead of exposing report generation forms.
- **Patient Report Detail Expansion (latest):** The patient-side report detail view now shows richer structured sections again (patient info, symptoms, observations, risk flags, recommendations, and doctor notes where available) while preserving the back-to-list navigation flow.
- **Settings Tab Rationalization (latest):** Settings now contains only functional controls. Placeholder toggles (dark mode, compact view, email alerts, missed-activity toggle, password/2FA placeholders, fake save action) were removed. The page now provides production-wired browser push controls plus patient schedule/timezone settings persisted through `PATCH /api/users/me-settings` with session refresh, and role-safe backend tests were added for patient-only settings updates.
- **Super-Fast Patient Check-In (latest):** Patient logging now supports one-tap presets (`Feeling normal`, `Slept poorly`, `Low activity day`), `Use yesterday's values`, and `Use smart defaults` based on recent trends, while retaining full manual entry. Backend now accepts optional source metadata and persists `entrySource` (`manual|preset|copied|defaulted`) plus structured `entryMetadata` on each health record. Existing slot ownership, schedule gating, and duplicate slot prevention remain enforced.
- **Actionable Alert Engine (latest):** Alerts now pass through category/type templates that enrich metadata with practical nudge fields: `triggerReason` (why triggered), `nextStep` (what to do now), `reviewAfterMinutes` (when to re-check), `escalationRule` (when to escalate), and optional `quickAction` CTA. Dedupe and push delivery behavior remain unchanged because enrichment occurs inside the existing alert service path. Frontend alert cards now render a “Do this now” block and support one-tap quick actions (navigate or resolve).
- **Medication Habit System Upgrade (latest):** Medication management now supports practical adherence actions: snooze reminders (5/10/15 mins), skip with reason, and taken-context capture (`takenWithFood`, `takenLate`) on logs. Refill tracking fields (`totalUnits`, `unitsRemaining`, `lowStockThreshold`) were added to medications, refill low-stock alerts are now created by the scheduler with dedupe, and missed-dose alerts include recovery guidance text. Patient medication analytics now include daily/weekly/monthly adherence windows in addition to the monthly aggregate.
- **Doctor Triage Inbox (latest):** A new doctor-only triage endpoint (`GET /api/doctor/triage`) now returns a ranked workload list with reason codes and urgency bands using batched aggregation (no per-patient query loops). Ranking prioritizes unresolved critical alerts, worsening health-risk trend, missed check-ins combined with poor adherence, then stable monitoring. Doctor dashboard UI now includes triage tabs (`Critical`, `Needs Review`, `Stable`) and patient-level “why ranked” explanations for transparent prioritization.
- **Shared Care Timeline (latest):** A unified timeline is now available for both patient and doctor workflows with a consistent event shape across health logs, medication events, blood reports, alerts, and doctor reports/comments. Backend role-safe endpoints now aggregate and merge events in reverse chronological order with `eventType` filtering and paginated responses (`GET /api/users/me/timeline` for patients and `GET /api/doctor/patients/:id/timeline` for linked doctors only). Frontend patient and doctor dashboards now render timeline cards with severity color cues, source labels, event filters, and Prev/Next pagination controls.
- **Caregiver Mode (latest):** Caregiver support is now reintroduced as a dedicated, read-only workflow with strict safety boundaries. Patients can link/unlink caregivers (`/api/users/caregivers/*`), caregivers get a dedicated protected dashboard route (`/caregiver`) and role-safe backend endpoints (`/api/caregiver/*`) for linked-patient vitals, alerts, and medication schedule visibility only. Caregivers cannot write health data, generate reports, or access doctor-only routes, and an emergency-assist action now creates a patient SOS escalation alert without granting medical edit capability.
- **Trust Layer (latest):** Prediction explainability and data-quality trust signals are now normalized across health-risk and blood-analysis paths. Backend now persists and returns structured trust metadata (`modelSource`, `confidence`, `confidenceLabel`, `whyChanged.topRiskFactors`, `missingDataImpact`) for both ML and fallback outcomes. Frontend now includes a practical “Why this result?” panel, confidence interpretation chip, missing-data impact badge, and explicit model-source visibility so users can understand prediction reliability at a glance.
- **Retention Loops (latest):** A new retention metrics flow is now implemented for patient daily engagement. Backend now exposes `GET /api/health/retention` with weekly completion summary, consecutive full-day streak count, week-over-week trend insights (sleep/activity/heart-rate), and positive reinforcement copy. Patient dashboard now renders dedicated insight cards for weekly progress, streak momentum, meaningful trend text (for example sleep improved vs last week), and encouragement messaging designed to improve daily return behavior.
- **Communication Layer (latest):** Lightweight secure doctor-patient follow-up primitives are now implemented. Doctors can add report comments and assign follow-up tasks (with due date) only for linked patients; patients can mark only their own tasks as completed. Each assignment/completion/comment transition is action-logged for auditability, and assignment/completion events now trigger alert notifications so both sides receive state updates.
- **Operational Reliability (latest):** Patient check-ins now support production-style offline reliability with durable local queue jobs, replay locks, exponential retry backoff, Service Worker background sync signaling, and idempotency replay protection (`clientSubmissionId`) end-to-end. Duplicate offline slot queueing is prevented client-side and preserved by backend slot dedupe/idempotent handling (409 or replay response treated as synced). Dashboard surfaces sync status and degraded ML mode banners sourced from backend summary status when fallback prediction mode is active.
- **Final Productization Pass (latest):** The frontend now has a cohesive visual layer with shared typography, spacing rhythm, and subtle entrance motion for key state transitions. Reusable empty/loading/error state components are wired into core patient/doctor report and medication views with clearer human microcopy and actionable guidance. Demo seed storytelling output was also refined to present a cleaner, interview-ready progression narrative without changing safety-critical behavior.
- **Chat Core + Realtime + UI (latest):** Secure doctor-patient messaging is now implemented end-to-end: backend `Conversation`/`Message` models, ownership-safe APIs for inbox/message send/read, delivery state (`sentAt`) and read state (`readAt`), plus RBAC restricted to linked doctor-patient pairs only. Realtime updates now run over authenticated SSE (`/api/realtime/stream`) for live message/read/typing and alert events with reconnect strategy, and frontend now includes mobile-first chat inbox/thread UI with unread badges, empty/loading/error states, and failed-message retry handling.
- **Timeline Density Tuning (latest):** Shared Care Timeline pagination is now intentionally compact in both patient and doctor dashboards, showing only the most recent 5 events per page instead of larger batches to reduce visual noise and preserve focus while still allowing navigation across history.
- **Caregiver Productization Complete (latest):** Caregiver mode now includes dedicated patient timeline/tasks visibility, consent-history retrieval, caregiver notification preferences, and persistent caregiver activity audit logs. New caregiver-safe endpoints (`/api/caregiver/patients/:id/timeline`, `/tasks`, `/consent-history`, `/preferences`, `/activity-log`) remain strictly read-only for medical data and preserve linked-patient ownership boundaries.
- **Blood OCR/Parser Ingestion Pipeline (latest):** Blood report ingestion now supports practical upload parsing via `POST /api/blood-reports/parse-upload` with structured extraction, per-field confidence, parser warnings, and manual correction support before final submission. Persisted blood reports now store ingestion metadata (file name, extraction confidence, field confidence, corrected fields), and frontend Blood Reports now provides upload + correction UX for real-world lab format variability.
- **College Submission Readiness Pack (latest):** The project now includes one-command demo data initialization (`npm run seed:demo` in backend), evaluator-friendly run flow, API surface summary, architecture diagram, test-proof commands, and presentation checklists documented below. Frontend CSS import order was also corrected to remove the Vite/PostCSS warning during production build.
- **Chat Bootstrap UX Fix (latest):** Secure chat no longer stalls on an empty inbox. When no conversation exists yet, patient/doctor users can now select their linked counterpart and send the first message directly, which auto-creates the conversation through the existing backend flow and unlocks normal thread behavior.
- **Patient-Controlled Caregiver Provisioning (latest):** Patients can now manage caregiver onboarding directly in Profile: create caregiver credentials (`name`, `email`, `password`) and auto-link in one step, link an existing caregiver by email, and remove/switch caregivers at any time. Backend now provides `POST /api/users/caregivers/create` with ownership checks, consent-history logging, and safe account-role validation.
- **Multi-Recipient Notification Routing (latest):** Alert creation now safely fans out patient alerts to care-team recipients without breaking existing APIs: patient always receives their alert, linked doctors receive escalation-class alerts (high risk, SOS, missed health checks, critical blood report), and linked caregivers receive alerts/reminders according to caregiver preferences (`notifyAlerts`, `notifyMedications`). Fan-out uses recipient-specific dedupe keys to prevent duplicates and push routing now reaches each recipient user directly.
- **Blood Report Detail Access Fix (latest):** Blood report cards are now openable from both patient and doctor workflows. Patient `Past Reports` and doctor patient-summary `Blood Reports` sections now open a structured detail view with summary, trend, findings, recommendations, and urgent actions instead of behaving like static cards.
- **Auth & User Linking (Step 1 updated):** Registration/login now supports patient timezone plus twice-daily health log schedule capture (`morningTime`, `eveningTime`, 5-minute reminder lead). A protected `/api/auth/me` session endpoint has been added, frontend route protection now uses a shared guard, and doctor-patient linking rules now reject invalid relinking/unlinking cases instead of silently allowing them.
- **Health Data Module (Step 2 updated):** Patient health logging is now structured into two daily slots (`morning` and `evening`) instead of unlimited ad-hoc submissions. Records now persist local date/time, slot metadata, and prediction results, duplicate same-slot submissions are blocked, and `/api/health/summary` provides today’s completion status plus 7/30-day logging adherence for the dashboard.
- **ML Integration (Step 3 updated):** Health-risk prediction is now integrated as a practical service boundary instead of a bare endpoint call. The backend uses a centralized ML client with timeout + fallback handling, prediction logging, and persistent explanation fields on each health record. The FastAPI `/predict` endpoint now returns summary text, risk factors, recommendations, input-quality notes, and class probabilities so the UI can explain why a patient is Low/Medium/High risk.
- **Reminder System (Step 4 updated):** The backend reminder scheduler now handles both medication reminders and health-log reminders. It creates deduped medication alerts at dose time, marks overdue medication logs as missed, sends health check reminders 5 minutes before morning/evening check-ins, and escalates missed health check-ins into doctor-visible alerts when a linked patient fails to log. Reminder alerts are auto-resolved when the patient completes the related action, and scheduler startup is now explicit instead of running on module import.
- **Blood Analyzer (Step 5 updated):** Blood reports now support practical metadata like report label, lab name, report date, fasting context, and clinical notes. The analyzer returns richer summaries, key findings, doctor-focused interpretation, urgent actions, and report-to-report trend direction so the output reads more like a real monitoring tool than a numeric calculator.
- **Doctor Dashboard (Step 6 updated):** The doctor workspace now pulls a broader patient overview including latest health-risk summary, latest blood-report risk/trend, health-log adherence, medication adherence, richer alert metadata, and patient blood-report history through doctor-only APIs. The doctor can now monitor both vital trends and lab trends from a single dashboard flow.
- **Backend (Node/Express):** Full CRUD for users, health records, medications, logs, alerts, and reports. Structured backend observability is implemented with request IDs plus API, error, prediction, action, and system logs. A node-cron scheduler is active to handle medication reminders every minute.
- **Frontend (React/Vite):** All patient and doctor pages are built, including complex dashboards for medication adherence, blood report risk analysis, and doctor-side patient viewing.
- **ML Service (FastAPI):** Hosts endpoints for Risk Prediction (`/predict` using a Random Forest model), Blood Analysis (`/blood/analyze`), and Report Summarization (`/report/summarize`).
- **Data:** A robust seed script (`backend/src/seedData.js`) exists to populate realistic 30-day health story data (patient -> health decline -> critical SOS -> recovery).

## 3. What We're Yet To Do
- **Security Regression Tests:** Add focused backend authorization tests for report access, doctor-patient alert visibility, and alert resolution boundaries so these fixes stay enforced.
- **Caregiver Credential Lifecycle Hardening:** Patient-side caregiver creation/switching is now implemented, but production-grade credential hardening is still pending (first-login password reset, invite link flow, and secure credential sharing path).
- **Care-Team Notification Preferences Expansion:** Caregiver preferences now drive alert fan-out and push delivery, but doctor-side notification preferences (opt-out windows, escalation channel preferences) are still pending for full operational flexibility.
- **Timezone Data Hygiene:** Existing users with legacy/default `UTC` timezone may still see check-in windows that do not match their real local time. Add a guided timezone correction flow (or migration script) so older accounts align with local reminder/check-in windows by default.
- **Timezone Auto-Detection Improvement:** We now allow manual timezone correction from Profile, but we should still add safe auto-detection/update prompts for legacy UTC users on login to reduce friction further.
- **Timezone UX Guidance:** Add a constrained timezone selector (IANA list/dropdown) on Profile/Register to prevent free-text timezone mistakes and avoid silent fallback to UTC.
- **Frontend Smoke QA:** Add a lightweight UI smoke test (or visual regression check) for dashboard chart mount/layout so future style/layout refactors do not reintroduce responsive chart sizing warnings.
- **Doctor Report Coverage:** Add backend tests for doctor report generation authorization (`doctor -> linked patient only`) and frontend integration tests for patient report list/detail navigation with back-flow persistence.
- **Account Security Settings:** Password change and 2FA settings were intentionally removed from Settings until end-to-end backend flows exist. Reintroduce only when secure APIs, verification UX, and audit logging are implemented.
- **Frontend Integration Test Harness:** Quick-check UX is fully wired and lint-clean, and backend tests now cover duplicate slot and source metadata persistence, but the repo still lacks a frontend component/integration test runner to automate checks like payload mode switching and post-submit UI refresh.
- **Alert Engine Extension:** Add template localization/personalization, per-user escalation channels (email/SMS fallback), and optional snooze/deferral actions so actionable nudges can adapt to patient preferences and clinical severity.
- **Medication UX Deepening:** We now support quick actions and refill intelligence, but we still need richer refill workflows (manual refill action/history), skip-reason analytics surfaced to doctors, and optional “taken without food” clinical guidance copy customization per medication type.
- **Triage Workflow Follow-up:** Triage ranking and reason codes are now live with tests, but next steps are pagination/filter persistence for very large rosters and optional SLA timers/escalation badges so doctors can track overdue critical items operationally.
- **Timeline UX Follow-up:** Shared timeline is live with filtering + pagination, but next steps are richer card drill-down (open related record/report), persisted filter state per user/session, and optional cursor-based pagination for very large histories.
- **Trust Layer Follow-up:** Add trend-aware explainability deltas (what changed vs last check-in/report), clinician-facing confidence calibration notes, and localized plain-language variants for health literacy levels.
- **Retention Loop Follow-up:** Extend retention metrics with personalized nudges by chronotype/behavior segment, add monthly milestone badges, and track reminder-to-check-in conversion so engagement interventions can be measured and tuned.
- **Communication Workflow Follow-up:** Add rich threaded discussion per report, task priority/recurrence fields, and doctor-side completion SLA tracking for larger patient panels.
- **Design System Follow-up:** Promote repeated dashboard card patterns into a formal component design system (tokens + variants) and add visual regression snapshots so polish stays consistent during future feature delivery.
- **Timeline Personalization Follow-up:** Expose per-user timeline density preferences (for example 5/10/20 per page) once usage feedback confirms whether fixed compact mode should remain the default.
- **Broader Automated Coverage:** The repo quality checks run again, but we still need deeper backend integration coverage, reminder scheduler tests, and frontend component tests so CI validates more than the current baseline.
- **Doctor Dashboard Pagination:** The patient list endpoint is now batched instead of N+1, but pagination and list filtering are still the next step for doctors managing very large patient rosters.
- **Environment Separation:** Add environment-specific `.env` management for production/staging secrets and deployment validation so local defaults are never reused in hosted environments.
- **Log Shipping & Retention:** Structured logs are now written locally to `backend/logs`, but production still needs log rotation, retention rules, and centralized shipping/search so observability works beyond a single node or dev machine.
- **Push Delivery Operations:** Generate production VAPID keys, install and provision the backend `web-push` dependency in deployed environments, and add delivery monitoring so browser notifications can be supported operationally.
- **Additional Delivery Channels:** Browser push is now implemented, but email/SMS escalation still needs to be added for users who are offline or do not keep a browser subscription active.
- **Production ML Operations:** Replace the synthetic-only training pipeline with clinically curated/observed data inputs, add versioned model artifacts plus evaluation storage, and expose admin-safe retraining / rollback workflows.
- **Real-Time In-App Sync:** Browser push is in place, but the in-app alert list still relies on polling. Replacing polling with WebSockets or SSE would make the open-dashboard experience more immediate and efficient.
- **Comprehensive Testing:** Add Jest/Supertest for backend endpoints and PyTest for the ML service.
- **Dockerization & CI/CD:** Containerize the 3 tiers (Frontend, Backend, ML Service) and write GitHub Actions for automated deployment.
- **Pagination & Optimization:** The Doctor Dashboard and Health Records fetches will need pagination as the database grows.
- **ML Model Retraining Pipeline:** Implement an endpoint or script to retrain the `health_model.joblib` as new data comes in.

## 7. College Submission Quickstart

### A. Run all 3 services
1. Backend
   - `cd backend`
   - `npm install`
   - `npm run seed:demo`
   - `npm run dev`
2. ML Service
   - `cd ml_service`
   - `pip install -r requirements.txt`
   - `python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload`
3. Frontend
   - `cd frontend`
   - `npm install`
   - `npm run dev`

### B. Demo accounts
- Patient: `patient@demo.com` / `password123`
- Doctor: `doctor@demo.com` / `password123`
- Caregiver: create from Register page with role `caregiver`, then link from patient profile flow.

### C. Architecture diagram
```mermaid
flowchart LR
  A["React/Vite Frontend"] --> B["Node/Express API"]
  B --> C["MongoDB Atlas"]
  B --> D["FastAPI ML Service"]
  B --> E["Scheduler + Push Alerts"]
  E --> A
```

### D. Core API map (submission scope)
- Auth: `/api/auth/register`, `/api/auth/login`, `/api/auth/me`
- Health: `/api/health`, `/api/health/summary`, `/api/health/retention`
- Alerts: `/api/alerts`, `/api/alerts/:id/resolve`, `/api/alerts/sos`
- Medication: `/api/medications/*`, `/api/medications/logs/*`
- Blood reports: `/api/blood-reports/parse-upload`, `/api/blood-reports/analyze`, `/api/blood-reports`
- Reports & follow-up: `/api/reports/*`
- Doctor: `/api/doctor/patients`, `/api/doctor/triage`
- Caregiver: `/api/caregiver/patients`, `/api/caregiver/patients/:id/{overview,alerts,timeline,tasks,consent-history}`
- Chat/Reatime: `/api/chat/*`, `/api/realtime/stream`

### E. Quality proof commands
- Backend tests: `cd backend && npm test -- --runInBand`
- Frontend lint: `cd frontend && npm run lint`
- Frontend build: `cd frontend && npm run build`
- ML tests: `cd ml_service && pytest`

### F. Known limitations (acceptable for college scope)
- Blood upload parser currently uses robust text extraction patterns; scanned-image OCR quality depends on source text quality.
- Browser push notifications require valid browser permissions and active service worker support.
- Real SMS/email escalation channels are not integrated (in-app/browser push only).

### G. 3-minute demo flow
1. Login as patient and show morning/evening slot check-in with super-fast preset or manual entry.
2. Show alert card with actionable guidance and trust panel (model source, confidence, missing-data impact).
3. Open medications and show adherence/snooze/refill behavior.
4. Upload and parse blood report text, correct one value, then analyze and show explanation.
5. Login as doctor and show triage ranking + patient reports/tasks/comments.
6. Login as caregiver and show read-only overview/timeline/tasks/consent history and emergency assist.

### H. Final release checklist
- [x] Auth + role-based route protection
- [x] Doctor-patient ownership checks
- [x] Caregiver read-only safety boundaries
- [x] ML + fallback behavior surfaced in UI
- [x] Scheduler reminders + adherence path
- [x] Blood analyzer + parse/correct flow
- [x] Chat core + realtime stream
- [x] Backend automated tests passing
- [x] Frontend lint/build passing

## 4. How the Output Should Be (Coding Standards)
When writing code for this project, you must adhere strictly to these rules:
1. **Architecture:** Respect the 3-tier boundary. Do not mix backend business logic into the frontend, and keep heavy computational/AI tasks inside the Python ML Service.
2. **Backend:** Node.js/Express. Every route must be protected by `authMiddleware` and restricted by role (`roleMiddleware`) where applicable. All API calls must utilize the `req.requestId` logger.
3. **Frontend:** React (Vite) + TailwindCSS. Use functional components and hooks exclusively. Use `lucide-react` for icons. UI must adhere to the color-coded safety standards (Green=Low, Yellow=Medium, Red=High risk).
4. **Database:** MongoDB Atlas + Mongoose. Do not use relational databases.
5. **Python/ML:** Follow PEP 8 standards. Use FastAPI for API routing.

## 5. Possible Errors & Gotchas
- **ML Service Disconnection:** The backend now reads the ML base URL from `ML_SERVICE_URL`. If the ML service is unavailable or times out, health-risk prediction, blood analysis, and doctor report generation all fall back to backend-side rules so the product remains usable with degraded intelligence rather than a hard failure.
- **Legacy Password Hash Error:** Legacy users created before the `bcrypt` upgrade (using SHA-256) will not be able to log in. **Fix:** Run `cd backend && node src/seedData.js` to wipe demo accounts and recreate them with `bcrypt`.
- **CORS Issues:** Currently, CORS is set to `*` for development. This needs to be tightened for production environments.
- **Cron Job Overlap:** The `node-cron` medication scheduler runs every minute. If you restart the server multiple times during development, ensure background processes aren't duplicating triggers.

## 6. Project Structure
```text
/
├── backend/                  # Node.js / Express
│   ├── src/
│   │   ├── config/           # DB & env configs
│   │   ├── controllers/      # Route logic (auth, health, doctor, etc.)
│   │   ├── middleware/       # Auth, Role, Logger
│   │   ├── models/           # Mongoose schemas (User, Alert, Medication, etc.)
│   │   ├── routes/           # Express routers
│   │   ├── scheduler/        # node-cron tasks (reminderCron.js)
│   │   ├── seedData.js       # Database seeder
│   │   └── server.js         # Entry point
│   └── package.json
│
├── frontend/                 # React / Vite / Tailwind
│   ├── src/
│   │   ├── components/       # Reusable UI (Sidebar, PageWrapper)
│   │   ├── context/          # AuthContext
│   │   ├── pages/            # Page components (Dashboard, Medications, Reports, etc.)
│   │   ├── services/         # API wrappers (axios instance)
│   │   ├── App.jsx           # Routing
│   │   └── main.jsx          # Entry point
│   └── package.json
│
└── ml_service/               # Python / FastAPI
    ├── app/
    │   ├── analyzers/        # Rule-based fallback & AI modules
    │   │   ├── blood_analyzer.py
    │   │   └── report_generator.py
    │   ├── health_model.joblib # Random Forest binary
    │   └── main.py           # FastAPI entry point
    ├── requirements.txt
    └── train_model.py        # Script to train/test ML model
```
