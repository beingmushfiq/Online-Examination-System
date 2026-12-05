# Changelog

All notable changes to the Online Examination System are documented in this file.
This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Phase 9 — API Integration Hardening, Security Enforcement & Documentation Suite
- Added `ImportQuestionsCsvRequest` enforcing `2 MiB` max payload size, `.csv`/`.txt` MIME type allowlisting, NUL-byte rejection, and switched CSV file uploads to `multipart/form-data` (`apiPostForm`) in `QuestionBankPage.tsx`.
- Created portable `SqlLike` wildcard escaping (`ESCAPE '!'`) across all 7 search endpoints and typed `FilterQueryRequest` FormRequests rejecting malformed query dates, enums, and pagination bounds with `422`.
- Built Redis/Cache-backed `EnforceIdempotencyKey` middleware deduplicating retried `POST` actions (`X-Idempotent-Replay: true`, `409 IDEMPOTENCY_CONFLICT`) alongside client `createIdempotencyKey()`, `AbortSignal` pass-through across TanStack Query and exports, and JSON `Blob` error decoding in `client.ts`.
- Added explicit Admin resource Policies (`CategoryPolicy`, `QuestionPolicy`, `UserGovernancePolicy`, admin abilities on `ExamPolicy`/`ExamAttemptPolicy`/`ResultPolicy`), removed deprecated Phase 1 probe routes (`/admin/status`, `/sudo-check`) and redundant `/versions`, added `GET /admin/attempts`, wired Student Profile Drawer (`UsersGovernancePage`) & Void Attempt workflow (`ResultsPage`), fixed `AuthController::register` pending-verification auto-login, aligned `oes.*` config keys in `AdminOperationsController`, and defaulted `SESSION_DOMAIN=null` in `backend/.env.example`.
- Synced `docs/api/openapi.yaml`, expanded Pest (`71/71` tests, `500` assertions), Vitest (`41/41`), and Playwright E2E (`11/11`), updated `DatabaseSeeder.php` with documented dev demo accounts (`toufiq@gmail.com` & `admin@gmail.com`), captured real Light/Dark UI screenshots in `docs/screenshots/`, and authored the complete `README.md` + `/docs` technical and academic suite.

### UI Polish & Interaction Upgrade
- Upgraded editorial typography to `Newsreader` + `Plus Jakarta Sans Variable` + `JetBrains Mono Variable` (`@fontsource-variable/jetbrains-mono`) and refined `tokens.css` with semantic `info` tokens, architectural elevation levels, smooth transitions (honoring `prefers-reduced-motion`), and theme-aware Recharts variables (`useChartTheme.ts`).
- Expanded [theme.tsx](frontend/src/lib/theme/theme.tsx) to support `light | dark | system` (light-first default), live OS `matchMedia` listeners, `<meta name="theme-color">` sync, quick header `<ThemeToggle />`, and 3-way `<ThemePreferenceSelector />` in Account & User Menu.
- Replaced custom Radix Toast with `Sonner` (`Toaster` themed to CSS tokens, icons, action buttons, ID deduplication, and global network drop/restore + session-expiry alerts) while preserving `useToast().notify()`.
- Added reusable interaction primitives (`AnimatedNumber`, `CopyButton`, `PasswordInput`, `ScrollProgressBar`, `BackToTopButton`), `Motion` `layoutId` active indicators (`WorkspaceLayout`, `Tabs`), focus-trapped Radix mobile drawer, and interactive `Card` hover lifts.
- Elevated `LandingPage` with GSAP staggered hero choreography, scoped `Lenis` smooth scrolling (`/` only), interactive Dual-Workspace switcher, lifecycle timeline, and mobile responsive header optimization (`390px` zero-overflow).
- Wrapped `/account/security` cleanly inside role-aware `AccountShell`, removed HTML entity typos in `StudentResultsPage`/`OperationsPage`, and configured Vite `manualChunks` reducing the main entry bundle from `849 kB` to `202 kB`.

### Phase 8 — Production Deployment Templates & Academic Submission Package
- Added full Ubuntu 24.04 VPS deployment blueprints under `deploy/`: TLS Nginx virtual hosts (`app.example.com`, `api.example.com`), PHP-FPM 8.5 pool (`oes-fpm.conf`), Supervisor queue worker config (`oes-worker.conf`), Cron scheduler & nightly backup schedule (`oes-scheduler`), `.env.production.example`, atomic `deploy-vps.sh`, and manual `workflow_dispatch` SSH workflow (`.github/workflows/deploy.yml`).
- Updated `docs/operations/deployment-runbook.md`, `docs/defect-register.md`, and `docs/requirements-traceability.md` to final verified state.
- Authored `docs/viva-preparation.md` (42 Q&A, 2-minute intro, 5-minute presentation outline, live demo script) and 7-chapter `docs/academic-project-report.md`, compiled into `docs/academic/Academic_Project_Report.pdf` and `docs/academic/Academic_Project_Report.docx`.

### Phase 7 — Dark Theme, Accessibility, Performance & Security Hardening
- Implemented CSP-safe light-first editorial Dark Theme (`ThemeProvider`, `ThemeToggle`, `applyStoredTheme()` before React hydration, `oes-theme` `localStorage` persistence) across Public/Auth, Student Portal, Exam Runner, and Admin Studio.
- Added semantic dark-mode foreground tokens (`--oes-accent-fg`, `--oes-danger-fg`, and `text-surface` inverse brand marks) achieving WCAG 2.2 AA contrast across buttons, active navigator tiles, checkboxes, and tooltips.
- Guarded `AuthController::register` with `$request->hasSession()` so non-stateful requests do not trigger unhandled session store exceptions.
- Added `k6` load test suite (`load/exam-load-test.js`, `load/README.md`) and MySQL consistent backup + non-destructive restore verification scripts (`deploy/scripts/backup-mysql.ps1`, `deploy/scripts/backup-mysql.sh`).
- Expanded Vitest (`theme.test.tsx`) and Playwright `@axe-core/playwright` Light & Dark WCAG 2.2 AA scans, executed a real MySQL backup/restore drill (`oes_dev`), and documented results in `docs/testing/performance-test-report.md` and `docs/security/hardening-checklist.md`.

### Phase 6 — Advanced Features
- Added `CsvSanitizer` (OWASP CSV formula injection neutralization across `=`, `+`, `-`, `@`, `\t`, `\r` prefixes) and `QuestionCsvService` supporting 500-row dry-run validation, duplicate detection, atomic imports, and formula-safe exports.
- Added `/api/v1/admin/questions/import`, `/api/v1/admin/questions/export`, `/api/v1/admin/results/export`, enriched `GET /api/v1/admin/reports/exams/{exam}` with per-question facility rates, distractor distributions, and top/bottom cohort discrimination indices, plus `AdminOperationsController` (`/api/v1/admin/ops`, sudo-gated `reconcile-overdue` and `release-due-results`).
- Built `ExamAnalyticsPage`, `OperationsPage`, CSV Import/Export UI in `QuestionBankPage`, and Results CSV Export in `ResultsPage`, route-split via `React.lazy()`.
- Added `CsvAndAnalyticsTest` (Pest), `AdminAdvanced.test.tsx` (Vitest), and Phase 6 E2E + `axe-core` verification.

### Phase 5 — Exam Engine Hardening
- Added `attemptQueue.ts` with tab-scoped `sessionStorage` offline pending-answer queueing (preserving earliest unsynced `baseRevision`) and `BroadcastChannel` multi-tab coordination.
- Hardened `StudentAttemptRunnerPage` with `online`/`offline` listeners, automatic sequential queue flush on reconnect, manual `Sync now` trigger, instant peer-tab takeover locking via `BroadcastChannel`, and `submitInFlightRef` double-click/duplicate-submit guard.
- Added `ExamResilienceTest.php` (duplicate HTTP submit idempotency & `attempts:reconcile-overdue`), `AttemptResilience.test.tsx`, and `resilience.spec.ts` (`E2E-009` timer expiry auto-submission, offline queue + reconnect recovery, multi-tab takeover).

### Phase 4 — Student Portal
- Added `ResultReleasedNotification` (database channel) triggered on manual and due result release, plus `StudentNotificationController` (`/api/v1/student/notifications`, mark read, mark all read) and updated `docs/api/openapi.yaml`.
- Built Student Portal views: real database `StudentDashboardPage` (summary metrics, active attempt resume banner, open/upcoming exams, recent results), searchable `StudentExamsPage` catalogue, pre-exam `StudentExamDetailPage` briefing & confirmation, distraction-free timed `StudentAttemptRunnerPage` (server-synced countdown, question palette, flagging, per-tab lease recovery, `base_revision` optimistic persistence, submission modal), `StudentResultsPage`, `StudentResultDetailPage` (visibility & answer-key policy enforcement), and `StudentNotificationsPage`.
- Route-split all Student Portal routes via `React.lazy()` and darkened `--oes-danger` to `#B4322C` (`>= 4.5:1` WCAG 2.2 AA badge contrast on `#FCECEB`).
- Added `StudentNotificationsTest` (Pest), `StudentPortal.test.tsx` (Vitest + MSW + RTL), and `e2e/tests/student.spec.ts` (`E2E-006`–`E2E-008`, `E2E-010`, `E2E-012`, `E2E-013` + `axe-core` scans across all Student screens).

### Phase 3 — Admin Studio
- Enhanced `GET /api/v1/admin/dashboard` with live database-derived exam participation and score distribution buckets.
- Built Admin Studio workspace: live Recharts dashboard with honest empty states, Category & Question Bank CRUD (search, category/difficulty/status filtering, archive/restore, conflict-safe delete), Examinations list & lifecycle controls (publish/close/reopen/archive, operational window settings, version history modal), and 5-step Exam Builder wizard with live computed marks & draft/published version editing.
- Built Student Results inspection (question-by-question breakdown) & release/withhold governance, Student Account governance & Administrator provisioning, and Security Audit Log viewer, all integrated with automatic `SudoModal` re-authentication on `403 SUDO_REQUIRED`.
- Route-split Admin Studio pages with `React.lazy()` and fixed WCAG 2.2 AA success contrast (`#0F6B56`) and keyboard-scrollable tables (`role="region"` + `tabIndex={0}`).
- Added frontend integration tests (`AdminStudio.test.tsx`) and Playwright workflows (`E2E-004`, `E2E-005`, `E2E-011`, `E2E-014` + `axe-core` scans across all Admin routes).

### Phase 0 — Discovery & Architecture
- Preserved original UML specification under `docs/uml/original/`.
- Authored Mermaid recreations and extended diagrams for Use Case, Class, Sequence, and Activity views.
- Authored system architecture, state machines, exam/attempt lifecycle specs, data integrity model, and ADRs 0001–0012.
- Authored OWASP ASVS 5.0.0 / Top 10:2025 threat model, security requirements, testing strategy, requirements traceability, data privacy policy, and OpenAPI 3.1 baseline.

### Phase 2 — Database & Backend Core
- Added normalized MySQL schema (`categories`, `questions`, `exams`, `exam_versions` with `draft_lock_key`, `exam_version_questions`, `exam_attempts` with `active_key`, `attempt_questions`, `attempt_answers`, `results`, `notifications`).
- Implemented Eloquent models with immutability guards (`ImmutableVersionException`, `ImmutableResultException`, append-only `AuditLog`).
- Implemented pure & transactional domain services (`ScoreCalculator`, `DeadlinePolicy`, `ExamAvailability`, `ExamDraftService`, `ExamPublicationService`, `ExamLifecycleService`, `AttemptStartService`, `AttemptLeaseService`, `AnswerService`, `AttemptFinalizationService`, `AttemptLifecycleService`, `AccountStatusService`, `AdminProvisioningService`, `ResultVisibilityService`, `ResultReleaseService`).
- Added scheduled overdue reconciliation (`attempts:reconcile-overdue`), due result release (`results:release-due`), and delayed `FinalizeAttemptAtDeadline` job.
- Added Laravel Policies, Form Requests, separate Student/Admin API Resources, full `/api/v1/student/*` and `/api/v1/admin/*` endpoints, updated `docs/api/openapi.yaml` (v0.2.0), and expanded Pest unit/feature/security/MySQL concurrency tests.

### Phase 1 — Foundation
- Initialized monorepo, GitHub repository, and multi-job CI pipeline.
- Built Laravel 13 API foundation with Sanctum stateful SPA auth, Admin TOTP MFA + recovery codes, sudo mode, progressive login lockouts, security headers, request correlation, and append-only audit logs.
- Built React + TypeScript SPA with Tailwind v4 light-first editorial design system, accessible Radix UI primitives, TanStack Query client, authentication flows, account security management, and Student/Admin workspace shells.
- Configured Playwright + axe-core E2E harness with initial auth and authorization workflows.
