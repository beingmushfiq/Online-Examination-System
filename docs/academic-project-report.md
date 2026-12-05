# Academic Project Report: Online Examination System

**A Production-Grade, Secure, and Server-Authoritative MCQ Examination Platform**

---

**Submitted by:**  
Department of Computer Science & Engineering  
- **Khandaker Mostafizur Rahman** — Student ID: `2233081416`
- **Noorjahan Khatun** — Student ID: `2233081401`
- **Sumaiya** — Student ID: `2241081241`

**Date:** December 2026  
**Repository:** Online Examination System Monorepo (`Laravel 13 + React 19 + TypeScript + MySQL 8.0 + Redis`)

---

## Abstract

Conventional academic online quiz prototypes frequently suffer from client-side timer tampering, mutable question banks corrupting historical grades, race conditions creating duplicate submissions, leaked answer keys in network payloads, and weak access controls. This project presents the design, implementation, and layered verification of a production-grade **Online Examination System** faithful to the original Object-Oriented UML specification (`Online_Examination_System_UML_Diagrams.pdf`) while meeting modern security, data-integrity, and accessibility engineering standards.

Built as a monorepo combining a **Laravel 13 REST API** backed by **MySQL 8.0** and **Redis**, and a **React 19 + TypeScript + Tailwind CSS v4** Single-Page Application, the system provides two dedicated workspaces: **Student Portal** and **Admin Studio**. Key architectural contributions include publish-time immutable examination snapshots (`exam_versions` and `exam_version_questions`), server-authoritative UTC deadlines with delayed finalization jobs and minute-level overdue reconciliation, MySQL `FOR UPDATE` row-locked idempotent submission, single-active-tab session leases paired with optimistic answer revision control and offline pending-answer recovery, strict answer-key isolation across API serializers, mandatory Administrator TOTP Multi-Factor Authentication, 15-minute Sudo re-authentication for destructive actions, OWASP CSV formula injection neutralization, item-level psychometric analytics (difficulty and discrimination indices), and WCAG 2.2 Level AA compliance across both Light and Dark themes.

Automated verification demonstrates **64 backend Pest tests (`448` assertions)** on real MySQL 8.0 and Redis, **Larastan Level 6 static analysis (`133/133` files)**, **31 frontend Vitest component/integration tests**, **10 end-to-end Playwright workflows with `@axe-core/playwright` WCAG 2.2 AA validation**, clean dependency and OpenAPI 3.1 audits, a verified MySQL backup/restore drill, and a 5-job GitHub Actions CI pipeline.

---

## Table of Contents

1. Chapter 1: Introduction & System Objectives
2. Chapter 2: UML Domain Analysis & Requirements Traceability
3. Chapter 3: System Architecture & Normalized Database Design
4. Chapter 4: Security Engineering & Threat Mitigation
5. Chapter 5: Implementation of Core Subsystems
6. Chapter 6: Layered Testing, Accessibility, Performance & Deployment Verification
7. Chapter 7: Conclusion, Limitations & Future Enhancements
8. References & Appendices

---

## Chapter 1: Introduction & System Objectives

### 1.1 Background & Motivation

Digital assessment platforms must operate under bursty, deadline-driven concurrency where network interruptions, accidental page reloads, multiple browser tabs, and concurrent auto-submission events occur routinely. If an examination timer is trusted in browser memory, or if an administrator updates a question while candidates are taking an exam, fairness and institutional auditability break down immediately.

### 1.2 Problem Statement

Basic CRUD examination applications fail across five critical dimensions:
1. **Historical Mutability:** Editing or deleting a question alters scores or question prompts shown in past student transcripts.
2. **Client-Side Trust:** Sending `correct_answer` inside active attempt payloads or enforcing timers only in JavaScript exposes the system to trivial inspection and clock manipulation.
3. **Concurrency Hazards:** Rapid double-clicks, parallel manual/timer submissions, or stale multi-tab edits cause duplicate results or silent answer loss.
4. **Privilege & Input Vulnerabilities:** Weak role checks allow horizontal/vertical IDOR, while unescaped CSV exports enable spreadsheet formula injection attacks.
5. **Operational Blindness:** Browser closure prior to submission leaves ungraded orphan attempts unless background reconciliation exists.

### 1.3 Core Objectives

- Preserve 100% of actors, domain classes, workflows, and state transitions specified in `Online_Examination_System_UML_Diagrams.pdf`.
- Separate immutable published examination versions (`exam_versions`) from mutable operational metadata (`exams`).
- Guarantee zero answer-key exposure to student clients prior to explicit visibility release.
- Enforce zero duplicate attempts per `(student, exam)` while active (`active_key`) and zero duplicate results per attempt (`UNIQUE(attempt_id)` + `FOR UPDATE` locking).
- Deliver an accessible (WCAG 2.2 AA), distraction-free Light/Dark examination interface with offline recovery and single-tab lease protection.
- Validate every invariant automatically through real database, cache, browser, and CI quality gates.

---

## Chapter 2: UML Domain Analysis & Requirements Traceability

The baseline academic specification in `docs/uml/original/Online_Examination_System_UML_Diagrams.pdf` defines Use Case (p. 2), Class (p. 3), Sequence (p. 4), and Activity (p. 5) diagrams. Mermaid recreations and explicit refinements are maintained under `docs/uml/` and `docs/uml-changes.md`.

### 2.1 Requirements Classification

To preserve strict academic traceability (`docs/requirements-traceability.md`), implemented capabilities are explicitly partitioned into three categories:

1. **Original UML Requirements (`UML-01`–`UML-12`):** Registration (`users`), Login/Logout, Exam Catalogue, Attempt Start & Timer, MCQ Navigation & Selection, Manual Submit, Auto-Submit on Timer Expiry, Automatic Score Evaluation, Result & Attempt History Viewing, Question Bank CRUD, Exam Creation/Duration/Marks Configuration, and Admin Result Inspection.
2. **Necessary Technical Enhancements (`ENH-01`–`ENH-11`):** Immutable `exam_versions` + `exam_version_questions`, `FOR UPDATE` finalization locking, DB-enforced `active_key` uniqueness, active-tab lease + `base_revision` conflict detection, offline `sessionStorage` answer queue, separate Student/Admin API resources, Admin TOTP MFA + Sudo mode + progressive lockout, ULID `public_id` route keys + CSP headers, account lifecycle (`active`/`suspended`/`deactivated`) + append-only `audit_logs`, explicit result visibility states (`pending_release`/`released`/`withheld`), and UTC backend storage with `Asia/Dhaka` display conversion.
3. **Optional Advanced Features (`ADV-01`–`ADV-11`):** Categories & difficulty enum, cryptographic `random_int()` question/option shuffling, configurable negative marking + floor-at-zero, OWASP-sanitized CSV question import/export, audited result CSV exports, item-level psychometric analytics (facility & discrimination indices), active sessions management, Admin Operations Console, database-backed in-app notifications, user-controlled Dark Theme, and operational configuration management.

### 2.2 End-to-End Traceability Summary

| UML ID | UML Artifact | Backend Endpoint / Service | Database Entities | Frontend Route | Automated Tests |
|---|---|---|---|---|---|
| `UML-01` | Use Case: Register | `POST /api/v1/auth/register` | `users` | `/register` | `RegistrationTest`, `E2E-001` |
| `UML-02` | Use Case: Login / Logout | `POST /api/v1/auth/login`, `/logout` | `users`, `sessions` | `/login`, Shell | `LoginLogoutTest`, `E2E-002`, `E2E-003` |
| `UML-03` | Student Exam Catalogue | `GET /api/v1/student/exams` | `exams`, `exam_versions` | `/student/exams` | `StudentPortal.test`, `E2E-006` |
| `UML-04` | Take Exam | `AttemptStartService` | `exam_attempts`, `attempt_questions` | `/student/attempts/:id` | `ExamEngineLifecycleTest`, `E2E-007` |
| `UML-05` | Answer MCQs | `AnswerService` (`PUT .../answers/{aq}`) | `attempt_answers` | `/student/attempts/:id` | `AttemptResilience.test`, `E2E-008` |
| `UML-06` | Submit Exam | `AttemptFinalizationService` | `exam_attempts`, `results` | `/student/attempts/:id` | `E2E-010`, `ExamResilienceTest` |
| `UML-07` | Auto-Submit Timer Expiry | `FinalizeAttemptAtDeadline`, `attempts:reconcile-overdue` | `exam_attempts`, `jobs`, `results` | `/student/attempts/:id` | `E2E-009` (`resilience.spec.ts`) |
| `UML-08` | Calculate Result | `ScoreCalculator` | `results`, `attempt_answers` | Internal Domain | `ScoreCalculatorTest` (boundary coverage) |
| `UML-09` | View Result & History | `GET /api/v1/student/results*` | `results`, `exam_attempts` | `/student/results*` | `E2E-012`, `StudentPortal.test` |
| `UML-10` | Manage Questions | `AdminQuestionController`, `QuestionCsvService` | `questions`, `categories` | `/admin/questions` | `QuestionAndCategoryTest`, `CsvAndAnalyticsTest`, `E2E-004` |
| `UML-11` | Create/Publish Exam | `ExamDraftService`, `ExamPublicationService` | `exams`, `exam_versions`, `exam_version_questions` | `/admin/exams*` | `ExamLifecycleTest`, `E2E-005`, `E2E-014` |
| `UML-12` | View Student Results | `AdminResultController`, `ResultReleaseService` | `results`, `users`, `exams` | `/admin/results*` | `GovernanceAndResultsTest`, `E2E-011` |

---

## Chapter 3: System Architecture & Normalized Database Design

### 3.1 Layered Architecture

The system follows a strict decoupled client-server REST architecture:
- **Presentation Tier (`frontend/`):** React 19, Vite 8, TypeScript 5.9 (`strict`), Tailwind CSS v4, Radix UI accessible primitives, React Hook Form + Zod validation, TanStack Query v5 server state synchronization, Axios (`withCredentials: true`, automatic XSRF token handling), and Recharts data visualizations.
- **API & Domain Tier (`backend/`):** Laravel 13 JSON REST API (`/api/v1/*`) organized with skinny controllers delegating all invariants to dedicated domain services (`app/Domain/*`), validated via Form Requests, authorized via Laravel Policies and custom middleware (`AssignRequestId`, `SecurityHeaders`, `EnsureAccountActive`, `EnsureRole`, `RequireMfa`, `RequireSudo`), and serialized cleanly through separate Student vs. Admin Resources.
- **Data & Coordination Tier:** MySQL 8.0 InnoDB (transactional ACID storage, foreign keys with `RESTRICT`/`CASCADE`, row locks, database sessions, and database job queues) paired with Redis 7 via `predis/predis` (rate limiting, progressive login lockouts, single-window TOTP replay prevention, and atomic cache locks).

### 3.2 Key Relational Schema & Integrity Invariants

1. **Identity & Audit (`users`, `sessions`, `audit_logs`):** `UserRole` (`student`, `admin`), `AccountStatus` (`pending_verification`, `active`, `suspended`, `deactivated`), encrypted MFA secret & hashed recovery codes, and append-only `audit_logs` blocking ORM updates and deletes.
2. **Question Bank (`categories`, `questions`):** Normalized categories (`ON DELETE RESTRICT` against `questions`), single-answer 4-option MCQs (`A`–`D`), `difficulty` (`easy`, `medium`, `hard`), and soft archiving (`is_active`) to keep historical references intact.
3. **Versioned Exams (`exams`, `exam_versions`, `exam_version_questions`):** `exams` manages slug, availability (`available_from`, `available_until`, `hard_cutoff`), and lifecycle (`draft`, `published`, `closed`, `archived`). Only one unpublished draft per exam is enforced via `draft_lock_key`. Publishing locks `exam_versions` and copies every question snapshot into `exam_version_questions`.
4. **Attempts, Answers & Results (`exam_attempts`, `attempt_questions`, `attempt_answers`, `results`):**
   - `exam_attempts.active_key` enforces at most one `in_progress` attempt per `(user_id, exam_id)` at the database level.
   - `attempt_questions` stores attempt-specific randomized ordering (`position`) and option permutation (`option_order`).
   - `attempt_answers` stores `(attempt_question_id, selected_option, revision)` for optimistic concurrency checks.
   - `results` enforces `UNIQUE(attempt_id)` and immutability guards after creation, isolating mutable visibility (`pending_release`, `released`, `withheld`) from frozen score numbers.

---

## Chapter 4: Security Engineering & Threat Mitigation

Security controls map to **OWASP ASVS 5.0.0** and **OWASP Top 10:2025** (`docs/security/threat-model.md`, `docs/security/hardening-checklist.md`):

- **Session & CSRF Protection:** Stateful Sanctum cookies (`HttpOnly`, `SameSite=Lax`, `Secure=true` in production) prevent JavaScript token exfiltration; `XSRF-TOKEN` + Origin/Referer validation stops cross-site state changes; `AuthController::register` guards `$request->hasSession()` so non-stateful clients never trigger unhandled 500s.
- **Authentication Hardening:** Passwords hashed via bcrypt; constant-time dummy verification mitigates user enumeration on login and forgot-password endpoints; progressive Redis lockout (`1m/5m/15m`) throttles brute force.
- **Administrative Assurance:** Mandatory TOTP MFA on `/api/v1/admin/*` routes (`RequireMfa`) with Redis single-window replay blocking and 10 single-use recovery codes, plus 15-minute `RequireSudo` elevation (verified by fresh password + TOTP) on sensitive operations (`release`, `withhold`, `void`, `suspend`, `deactivate`, `createAdmin`, `ops/reconcile-overdue`, `ops/release-due-results`).
- **Answer-Key & Data Isolation:** Separate serializers ensure `correct_answer` and `explanation` never leave the backend during exams or closed visibility windows. Horizontal IDOR checks in Policies deny cross-student reads (`403`) across attempts, results, and notifications.
- **XSS, CSP & Formula Injection Defense:** React omits `dangerouslySetInnerHTML` (enforced by ESLint `react/no-danger`); strict CSP blocks `unsafe-inline` scripts (theme bootstrap executes synchronously from bundled `main.tsx`); `CsvSanitizer` prefixes spreadsheet formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`) with `'`.

---

## Chapter 5: Implementation of Core Subsystems

### 5.1 Backend Domain Engine

- **`ScoreCalculator` & `DeadlinePolicy`:** Pure domain calculators verified across boundary inputs (zero score, maximum score, unanswered neutrality, negative-marking floor, half-up rounding, rejection of zero total marks, and strict `expires_at + 2s` save grace).
- **`AttemptStartService` & `AttemptLeaseService`:** Atomically checks exam availability, quota (`max_attempts` ignoring voided attempts), generates cryptographic permutations, schedules `FinalizeAttemptAtDeadline`, and issues tab-scoped leases.
- **`AnswerService` & `AttemptFinalizationService`:** Validates active lease and `base_revision` before persisting answers, then locks the attempt row (`FOR UPDATE`) during submission to compute scores and emit a single immutable `Result`.
- **CSV & Psychometrics:** `QuestionCsvService` performs UTF-8 header checks, 500-row limits, dry-run validation reporting exact line errors, and atomic transaction commits. `AdminResultController::examReport` computes cohort quartiles/top-bottom split discrimination indices (`D`) and facility rates (`p`).

### 5.2 Frontend Workspaces & Resilience

- **Editorial Design System & Dark Theme:** Custom semantic token architecture (`--oes-canvas`, `--oes-surface`, `--oes-ink`, `--oes-accent`, `--oes-accent-fg`, `--oes-danger-fg`) ensuring >= 4.5:1 contrast in Light (`#F7F8F6` canvas) and Dark (`#11151C` canvas) modes with `ThemeToggle` persistence.
- **Admin Studio (`/admin/*`):** Recharts dashboard (`AdminDashboardPage`), category & question bank CRUD + CSV import/export (`QuestionBankPage`), 5-step Exam Builder (`ExamBuilderPage`), version history & lifecycle controls (`ExamsPage`), psychometric item analytics (`ExamAnalyticsPage`), sudo-protected result & user governance (`ResultsPage`, `UsersGovernancePage`), audit logs (`AuditLogsPage`), and health/reconciliation Operations Console (`OperationsPage`).
- **Student Portal (`/student/*`):** Live dashboard (`StudentDashboardPage`), searchable exam catalogue (`StudentExamsPage`), pre-exam rule confirmation (`StudentExamDetailPage`), distraction-free timed runner (`StudentAttemptRunnerPage`) with offline `sessionStorage` queue + `BroadcastChannel` tab takeover sync, visibility-aware result views (`StudentResultDetailPage`), attempt history (`StudentResultsPage`), and notification tray (`StudentNotificationsPage`).

---

## Chapter 6: Layered Testing, Accessibility, Performance & Deployment Verification

Every claim below is derived strictly from executed commands after final edits (`docs/testing/test-results.md`):

| Verification Layer | Tooling & Target | Observed Outcome |
|---|---|---|
| **Backend Unit & Feature Tests** | Pest PHP on MySQL 8.0 (`oes_test`) + Redis | **64 passed, 0 failed** (`448` assertions, `11.33s`), including boundary math, auth/MFA/sudo, policy authz, CSV injection, and 2-connection MySQL locking/FK/unique tests |
| **Backend Code Quality** | Laravel Pint & Larastan (PHPStan Level 6) | `pint --test` passed; `133/133` PHP files analyzed with `0` errors |
| **Frontend Lint, Types & Build** | ESLint (`jsx-a11y`, `react/no-danger`), `tsc -b --noEmit`, Vite 8.4.1 | `0` lint errors, `0` TypeScript errors, production build `1.19s` |
| **Frontend Component & Integration** | Vitest + React Testing Library + MSW (`jsdom`) | **10 files, 31 tests passed, 0 failed** (schemas, UI primitives, Admin Studio flows, Student Portal, offline queue, double-submit guard, theme toggle) |
| **End-to-End & Accessibility** | Playwright Chromium + `@axe-core/playwright` (`oes_e2e`) | **10 passed, 0 failed** (`1.5m`) covering `E2E-001`–`E2E-014` + `resilience.spec.ts` + `0` critical/serious WCAG 2.2 AA violations across Public, Student, and Admin views in both **Light & Dark** themes |
| **MySQL Backup & Restore Drill** | `deploy/scripts/backup-mysql.ps1 -Database oes_dev -VerifyRestore` | `42.74 KB` dump (`SHA-256: cbf223...09b48c`) restored into isolated `oes_dev_restore_verify`, table counts verified (`users=3, exams=1, questions=6`), temporary DB dropped |
| **Concurrency & Idempotency Probe** | 8-worker Node script vs `php artisan serve --env=e2e` + MySQL + Redis | `7401.4ms` total, `0` errors (`48` answer saves + `8` parallel double-submit pairs), `0` duplicate `results` (`load/exam-load-test.js` authored for `k6` staging runs) |
| **Security & Spec Hygiene** | `composer audit`, `npm audit --audit-level=high`, `@redocly/cli lint` | `0` Composer advisories, `0` high/critical npm vulns, OpenAPI 3.1 valid (`63ms`, `0` errors) |
| **GitHub Actions CI Pipeline** | 5 parallel Ubuntu jobs (`main` @ `96abb88`, Run `47476862212`) | All 5 jobs green: PHP 8.4 (`1m40s`), PHP 8.5 (`1m12s`), Frontend (`1m11s`), Security & Spec Audits (`15s`), Playwright E2E & A11y (`3m10s`) |

### Deployment Readiness (`deploy/` & `.github/workflows/deploy.yml`)

Production Ubuntu 24.04 VPS templates are provided under `deploy/` covering Nginx HTTPS virtual hosts (`app.example.com` and `api.example.com`), tuned PHP-FPM 8.5 pools, Supervisor `queue:work` workers, Cron minute scheduler & daily backups, atomic `deploy-vps.sh`, `.env.production.example`, and a manual `workflow_dispatch` GitHub Actions SSH deployment pipeline parameterized by environment secrets.

---

## Chapter 7: Conclusion, Limitations & Future Enhancements

### 7.1 Conclusion

The Online Examination System successfully fulfills all 12 core UML requirements while addressing every critical security, concurrency, timing, and accessibility risk common in naive assessment software. Through immutable publish-time versioning, server-authoritative deadlines, pessimistic row locking, strict answer-key isolation, administrative MFA + Sudo controls, and comprehensive automated verification on real MySQL and Redis instances, the system stands ready for production VPS deployment.

### 7.2 Known Scope Boundaries & Operational Next Steps

1. **Staging `k6` & OWASP ZAP Execution:** `k6` and `OWASP ZAP` binaries were not present in the local Windows development environment; full multi-worker load benchmarking (`load/exam-load-test.js`) and dynamic ZAP scanning are scheduled as final pre-cutover gates in `docs/operations/deployment-runbook.md` once VPS domain secrets are configured.
2. **Future Functional Extensions:** Plain-text MCQ prompts can be extended via version-scoped media attachments or KaTeX math rendering without altering historical snapshot integrity, and optional SMTP email verification can be enabled via `OES_EMAIL_VERIFICATION=true`.

---

## References

1. Original System UML Specification — `docs/uml/original/Online_Examination_System_UML_Diagrams.pdf`
2. OWASP Application Security Verification Standard (ASVS) 5.0.0 & OWASP Top 10
3. Laravel 13 Framework Documentation (Sanctum, Eloquent Transactions & Locking, Queues, Scheduling)
4. React 19, TypeScript 5.9, TanStack Query v5, and W3C Web Content Accessibility Guidelines (WCAG) 2.2 Level AA
5. System Architecture Decision Records (`docs/architecture/decision-records/ADR-0001.md`–`ADR-0012.md`) and OpenAPI 3.1 Contract (`docs/api/openapi.yaml`)
