# Academic Project Report: Online Examination System

**A Production-Grade, Server-Authoritative, and Security-Hardened MCQ Examination Platform**

---

| Institutional Metadata | Project Details |
| --- | --- |
| **Institution / University** | `[University / Institution Name]` |
| **Department** | Department of Computer Science & Engineering |
| **Course** | `[Course Code & Title]` |
| **Supervisor** | `[Supervisor Name & Designation]` |
| **Submission Date** | December 2026 |
| **Repository** | <https://github.com/beingmushfiq/Online-Examination-System> |

**Submitted by:**
- **Khandaker Mostafizur Rahman** — Student ID: `2233081416`
- **Noorjahan Khatun** — Student ID: `2233081401`
- **Sumaiya** — Student ID: `2241081241`

---

> [!NOTE]
> Fields shown in square brackets (`[University / Institution Name]`, `[Course Code & Title]`, `[Supervisor Name & Designation]`) were not recorded in the software repository and should be filled in by the authors prior to printed/PDF university submission.

---

## Abstract

Conventional student-level online quiz applications frequently trust browser-side countdown clocks, embed `correct_answer` fields inside client API responses, allow question edits to alter historical exam transcripts retroactively, and fail under concurrent submission bursts or dropped connections. This project presents the complete engineering, security hardening, and layered verification of an **Online Examination System** faithful to the canonical UML specification ([Online_Examination_System_UML_Diagrams.pdf](uml/original/Online_Examination_System_UML_Diagrams.pdf)).

Implemented as a full-stack monorepo combining a **Laravel 13 JSON REST API** (PHP `8.4`/`8.5`, MySQL `8.0` InnoDB, Redis `7`), and a **React 19.3 + TypeScript 5.9 SPA** (Tailwind CSS v4, TanStack Query v5, Radix UI, Recharts), the system provides strict isolation between **Student Portal** and **Admin Studio**. Key architectural contributions include publish-time immutable examination snapshots (`exam_versions`, `exam_version_questions`), server-authoritative UTC deadlines (`DeadlinePolicy`) backed by delayed jobs and minute-level reconciliation, pessimistic `SELECT ... FOR UPDATE` finalization (`AttemptFinalizationService`) with DB-enforced single active attempt keys (`active_key`), active-tab lease tokens paired with `BroadcastChannel` multi-tab coordination and offline `sessionStorage` answer recovery, strict answer-key isolation, Admin TOTP MFA and 15-minute Sudo mode, `Idempotency-Key` request deduplication, portable `LIKE` wildcard escaping (`SqlLike`), OWASP CSV formula neutralization, item-level psychometric analytics, and Light/Dark WCAG 2.2 Level AA accessibility.

Final post-Phase-9 verification demonstrates **71 backend Pest tests (`500` assertions)** passing on real MySQL 8.0 and Redis, **Larastan Level 6 static analysis (`147/147` files, `0` errors)**, **41 frontend Vitest tests across 11 suites**, **11 end-to-end Playwright + `@axe-core/playwright` workflows**, valid OpenAPI 3.1 linting (`0` errors), and clean Composer/npm dependency audits (`0` advisories).

---

## Table of Contents

1. [Chapter 1: Introduction & System Objectives](#chapter-1-introduction--system-objectives)
2. [Chapter 2: UML Domain Modeling & Requirements Traceability](#chapter-2-uml-domain-modeling--requirements-traceability)
3. [Chapter 3: System Architecture & Relational Database Design](#chapter-3-system-architecture--relational-database-design)
4. [Chapter 4: Security Engineering & Audit Hardening](#chapter-4-security-engineering--audit-hardening)
5. [Chapter 5: Implementation of Core Subsystems](#chapter-5-implementation-of-core-subsystems)
6. [Chapter 6: Verification, Accessibility & Concurrency Results](#chapter-6-verification-accessibility--concurrency-results)
7. [Chapter 7: Conclusion, Limitations & Future Work](#chapter-7-conclusion-limitations--future-work)
8. [References & Appendices](#references--appendices)

---

## Chapter 1: Introduction & System Objectives

### 1.1 Background & Motivation
Online academic assessments must uphold fairness and auditability under unstable student networks, accidental browser reloads, duplicate rapid clicks, and concurrent deadline expiration across dozens or hundreds of active candidates. A server-authoritative architecture ensures institutional integrity without compromising candidate usability.

### 1.2 Problem Statement
Basic CRUD assessment systems commonly fail across five critical areas:
1. **Historical Mutability:** Editing a question alters previously graded student transcripts.
2. **Client-Side Trust:** Relying on JavaScript timers or exposing correct options inside active exam JSON enables trivial client tampering.
3. **Concurrency Hazards:** Double-clicks, parallel timer/manual submissions, or multi-tab race conditions create duplicate result rows or overwrite newer answers.
4. **Access & Input Flaws:** Missing object-level Policies permit horizontal/vertical IDOR; unescaped search wildcards and raw CSV exports expose databases and Excel clients to abuse.
5. **Orphaned Attempts:** Closing a tab before clicking Submit leaves `in_progress` attempts ungraded without scheduled server reconciliation.

### 1.3 Objectives
- Implement all 12 core UML workflows (`UML-01`–`UML-12`) cleanly across React, Laravel, and MySQL.
- Guarantee historical immutability via publish-time `exam_versions` and `exam_version_questions` snapshots.
- Guarantee single active attempt (`active_key`), single finalized result (`UNIQUE(attempt_id)` + `FOR UPDATE`), and HTTP `Idempotency-Key` deduplication.
- Enforce OWASP-aligned authentication, TOTP MFA, 15-minute Sudo confirmation, Policy authorization, and zero answer-key leaks.
- Verify behavior empirically via real MySQL/Redis integration tests, Vitest, Playwright Chromium E2E, and `@axe-core/playwright`.

---

## Chapter 2: UML Domain Modeling & Requirements Traceability

The baseline specification in [Online_Examination_System_UML_Diagrams.pdf](uml/original/Online_Examination_System_UML_Diagrams.pdf) defines Use Case, Class, Sequence, and Activity models, preserved under [`docs/uml/`](uml/) and refined in [`docs/SRS.md`](SRS.md) and [`docs/requirements-traceability.md`](requirements-traceability.md).

| Group | IDs | Summary Scope |
| --- | --- | --- |
| **Original UML Requirements** | `UML-01`–`UML-12` | Register, Login/Logout, Exam Catalogue, Timed Attempt Start, MCQ Answer Persistence, Manual Submit, Auto-Submit on Timer End, Automatic Score Calculation, Result History, Question Bank CRUD, Exam Builder & Marks, Admin Results Inspection |
| **Technical Enhancements** | `ENH-01`–`ENH-11` | Immutable version snapshots, `FOR UPDATE` finalization, `active_key` DB lock, Tab Lease + `revision` conflict guards, Offline `sessionStorage` queue, Separate API Resources, TOTP MFA + Sudo + Progressive Lockout, ULID routes + CSP, Account lifecycle + Append-only Audit Logs, Result visibility states, UTC backend storage + `Asia/Dhaka` display |
| **Advanced Capabilities** | `ADV-01`–`ADV-11` | Categories & Difficulty, `random_int()` shuffles, Negative marking + score floor, Formula-safe CSV multipart import/export, Item psychometric analytics (facility & discrimination index), Active session revocation, Operations console, DB notifications, Dark Theme WCAG 2.2 AA, Operational cutoff schedules, HTTP `Idempotency-Key` & `AbortSignal` resilience |

---

## Chapter 3: System Architecture & Relational Database Design

Full architectural diagrams and data dictionaries are detailed in [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) and [DATABASE_DESIGN.md](DATABASE_DESIGN.md).

- **Decoupled Tiers:** React 19.3 + TypeScript SPA communicates over HTTPS cookie-based Sanctum sessions with Laravel 13 controllers that delegate business invariants to pure/transactional services (`app/Domain/*`), backed by MySQL 8.0 InnoDB and Redis 7.
- **Database Integrity (11 Migrations / 17 Physical Tables):**
  - `users`, `audit_logs` (ORM append-only), `categories`, `questions`, `exams`, `exam_versions` (generated unique `draft_lock_key`), `exam_version_questions` (frozen snapshots), `exam_attempts` (unique `active_key`), `attempt_questions` (unique `position` & question), `attempt_answers` (`revision` guard), `results` (unique `attempt_id`, immutable finalized score hook), `notifications`, and framework `sessions`, `cache`, `jobs`, `failed_jobs`, `personal_access_tokens`.

---

## Chapter 4: Security Engineering & Audit Hardening

Detailed control mappings and verified remediation logs appear in [SECURITY_REPORT.md](SECURITY_REPORT.md).

- **Stateful Sanctum Cookies & CSRF:** Eliminates `localStorage` bearer token theft risks; pairs `HttpOnly`, `SameSite=Lax`, and `XSRF-TOKEN` headers.
- **Role, Policy & MFA/Sudo Defense-in-Depth:** Every student and admin route checks middleware (`account.active`, `role`, `mfa.required`, `sudo`) **and** explicit Policy / Gate checks (`CategoryPolicy`, `QuestionPolicy`, `ExamPolicy`, `ExamAttemptPolicy`, `ResultPolicy`, `UserGovernancePolicy`, `access-admin-studio`).
- **Phase 9 Hardening Closures (`F-01`–`F-08`):** Hardened multipart CSV uploads (`ImportQuestionsCsvRequest`), escaped `%`/`_`/`!` across all 7 `LIKE` search endpoints (`SqlLike`), validated query parameters (`FilterQueryRequest`), built `EnforceIdempotencyKey` middleware, fixed pending-verification auto-login (`AuthController::register`), aligned `oes.*` ops config keys, wired `showStudent` & `voidAttempt` workflows, and removed deprecated Phase 1 probes.

---

## Chapter 5: Implementation of Core Subsystems

- **Assessment & Scoring Engine:** `ScoreCalculator` computes exact fractional marks, optional negative deductions, floor-at-zero clamping, half-up percentage rounding, and rejects invalid 0-total-mark drafts before publication (`ExamPublicationService`).
- **Resilient Student Exam Runner:** `StudentAttemptRunnerPage` synchronizes countdowns from server UTC timestamps, persists selections with `X-Attempt-Lease` and `base_revision`, queues offline selections in tab-scoped `sessionStorage`, flushes sequentially on reconnect, coordinates peer-tab takeover via `BroadcastChannel`, and prevents double submissions.
- **Admin Studio & Psychometric Reporting:** `AdminResultController::examReport` computes pass rates, mean/median/min/max scores, option distractor counts, item facility rates, and top/bottom `27%` cohort discrimination indices.

---

## Chapter 6: Verification, Accessibility & Concurrency Results

Full evidence and command outputs are documented in [TESTING_REPORT.md](TESTING_REPORT.md):
- **Laravel Pint & Larastan Level 6:** Passed cleanly across **`147/147` PHP files (`0` errors)**.
- **Pest PHP (MySQL 8.0 `oes_test` + Redis):** **`71` tests passed (`500` assertions, `12.49s`)**, including two-connection InnoDB row-lock race testing and Phase 9 security/idempotency tests.
- **Frontend ESLint, `tsc -b`, Vitest & Vite Build:** **`0` lint/type errors, `41/41` Vitest tests (`11` files), `1.61s` build**.
- **Playwright Chromium E2E + `@axe-core/playwright`:** **`11/11` end-to-end specs passed (`1.8m`)**, covering auth, exam lifecycle, offline/timer resilience, admin governance, Light & Dark WCAG 2.2 Level AA contrast (`0` critical/serious violations).
- **Backup & Spec Audits:** MySQL single-transaction dump + isolated schema restore drill (`oes_dev_restore_verify`) verified cleanly; Redocly OpenAPI 3.1 lint valid in `71ms` (`0` errors); Composer/npm audits report `0` vulnerabilities.

---

## Chapter 7: Conclusion, Limitations & Future Work

All core academic objectives (`UML-01`–`UML-12`) and production hardening milestones (`ENH-01`–`ENH-11`, `ADV-01`–`ADV-11`) are implemented and verified. Remaining scope boundaries (`MCQ`-only question types, email-verification resend flow when enabled, and live VPS `k6` / OWASP ZAP cutover execution) are documented transparently in [LIMITATIONS_AND_FUTURE_WORK.md](LIMITATIONS_AND_FUTURE_WORK.md).

---

## References & Appendices

1. Baseline Domain Specification — [`docs/uml/original/Online_Examination_System_UML_Diagrams.pdf`](uml/original/Online_Examination_System_UML_Diagrams.pdf)
2. OpenAPI 3.1 Contract — [`docs/api/openapi.yaml`](api/openapi.yaml)
3. Software Requirements Specification — [`docs/SRS.md`](SRS.md)
4. Architecture Decision Records — [`docs/architecture/decision-records/`](architecture/decision-records/README.md)
5. Compiled Academic Artifacts — [`docs/academic/Academic_Project_Report.pdf`](academic/Academic_Project_Report.pdf), [`docs/academic/Academic_Project_Report.docx`](academic/Academic_Project_Report.docx) *(pre-Phase-9 snapshot; refer to this Markdown document for Phase 9 latest metrics)*
