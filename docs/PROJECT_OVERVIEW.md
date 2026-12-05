# Project Overview — Online Examination System

**Repository:** <https://github.com/beingmushfiq/Online-Examination-System>  
**Academic Unit:** Department of Computer Science & Engineering (`[University / Institution Name]`)  
**Course:** `[Course Code & Title]`  
**Project Status:** Phases 0–9 Complete & Verified (2026-12-06)

---

## 1. Purpose & Problem Statement

Conventional web-based quiz prototypes commonly trust browser JavaScript timers, serialize answer keys inside active examination payloads, allow mutable question banks to overwrite historical student records, and lack pessimistic locking against duplicate submissions.

The **Online Examination System** resolves these structural flaws by engineering a decoupled full-stack assessment platform anchored on:

- **Server-Authoritative UTC Timing:** Attempt deadlines (`expires_at`) are stamped on the server at attempt start, capped by exam `hard_cutoff` (`available_until`), enforced with a strict `2s` save network grace (`DeadlinePolicy`), finalized by delayed queue jobs (`FinalizeAttemptAtDeadline`), and recovered by minute-level reconciliation (`attempts:reconcile-overdue`).
- **Publish-Time Exam Immutability:** Examinations are authored in mutable drafts and frozen upon publication into immutable `exam_versions` and `exam_version_questions` snapshot rows. Editing or archiving bank questions afterward never mutates historical student transcripts.
- **Row-Locked Concurrency Control:** Database-generated `active_key` prevents duplicate active attempts per student/exam, while `AttemptFinalizationService` uses InnoDB `SELECT ... FOR UPDATE` locks and `UNIQUE(attempt_id)` on `results` so concurrent submit triggers produce exactly one immutable result.
- **Zero-Exposure Answer Keys & Layered Security:** Separate Student and Admin API Resources structurally exclude `correct_answer` and `explanation` until `ResultVisibilityService` verifies released visibility, `show_correct_answers`, and ended exam window. Admin operations enforce TOTP MFA (`RequireMfa`), 15-minute Sudo re-authentication (`RequireSudo`), Laravel Policies, and `EnforceIdempotencyKey` deduplication.

---

## 2. Core Objectives & Scope

| Objective | Implementation Scope | Verification |
| --- | --- | --- |
| **Preserve UML Domain Model (`UML-01`–`UML-12`)** | Student registration/auth, exam catalogue, timed attempts, MCQ saving, manual/timer submission, auto-scoring, result history, question bank CRUD, exam builder, admin results review | Automated Pest + Vitest + Playwright E2E |
| **Enforce Technical & Security Enhancements (`ENH-01`–`ENH-11`)** | Immutable snapshots, `FOR UPDATE` finalization, single-tab leases + `BroadcastChannel`, offline `sessionStorage` answer queue, TOTP MFA + Sudo, append-only `audit_logs`, ULID `public_id` route keys, `SqlLike` escaping, `Idempotency-Key` | `71` Pest tests (`500` assertions), Larastan L6 (`147/147` files) |
| **Deliver Advanced Capabilities (`ADV-01`–`ADV-11`)** | Category taxonomy, cryptographic `random_int()` shuffles, configurable negative marking, OWASP CSV sanitizer + multipart dry-run/import/export, item difficulty & discrimination analytics, session revocation, DB notifications, Light/Dark WCAG 2.2 AA theme | `41` Vitest tests, `11` Playwright + `@axe-core/playwright` specs |

---

## 3. Actors & Functional Boundaries

- **Guest:** Views public editorial Landing Page, registers (`POST /api/v1/auth/register`, unconditionally forced to `student` role), signs in (`POST /api/v1/auth/login`), completes TOTP MFA challenge, or resets forgotten passwords.
- **Student (`/student/*`):** Inspects personalized dashboard metrics, filters available/upcoming/ended published exams, reviews exam rules, completes timed MCQ sessions with offline queuing & active-tab protection, views visibility-controlled transcripts, manages notifications, and secures sessions/MFA under `/account/security`.
- **Administrator (`/admin/*`):** Manages categories and MCQs, validates & imports RFC 4180 CSV batches, constructs versioned multi-step exams, governs lifecycle states (`publish`, `close`, `reopen`, `archive`) and operational schedules, voids stuck active attempts and releases/withholds results under Sudo mode, inspects item psychometrics, suspends/reactivates/deactivates student accounts, provisions peer admins, reviews append-only audit logs, and triggers manual overdue/result-release sweeps.

---

## 4. Scope Boundaries & Constraints

1. **Assessment Type:** Single-choice 4-option (`A`–`D`) MCQs per UML specification; open-ended essay grading, proctored webcam streaming, and multi-select checkboxes are outside current scope.
2. **External Staging Runtime:** Local Windows verification covers MySQL 8.0, Redis, Laravel API, Vite SPA, Chromium Playwright/axe-core, `composer audit`, `npm audit`, and Redocly OpenAPI lint. External VPS deployment manifests exist under [deploy/](../deploy/) and have not yet been executed against a public internet host; `k6` and OWASP ZAP binaries remain staging pre-cutover gates.
3. **Email Verification Toggle:** `OES_EMAIL_VERIFICATION=false` by default (accounts register as `active`). Enabling `true` creates `pending_verification` accounts cleanly without auto-login, while self-service verification email resend/consume endpoints remain a future extension ([LIMITATIONS_AND_FUTURE_WORK.md](LIMITATIONS_AND_FUTURE_WORK.md)).
