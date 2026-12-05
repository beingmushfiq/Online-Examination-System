# Software Requirements Specification (SRS)

**Project:** Online Examination System  
**Standard Alignment:** IEEE 830 / ISO/IEC/IEEE 29148  
**Last Updated:** 2026-12-06

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification defines the functional, external interface, data integrity, security, performance, and accessibility requirements implemented in the **Online Examination System**.

### 1.2 Scope & Stakeholders
- **Students:** Self-register, browse open/upcoming published exams, complete timed MCQ sessions resiliently, inspect released transcripts, manage notifications, and harden personal account security.
- **Administrators:** Manage categories, question bank items, CSV batch imports/exports, multi-step draft/published exam versions, student/admin accounts, result visibility, attempt voiding, audit telemetry, and manual operations sweeps.

---

## 2. Functional Requirements

### 2.1 Authentication & Account Lifecycle
- **FR-01:** Public registration (`POST /auth/register`) shall validate unique normalized email, name, and strong password (`PasswordPolicy`), enforce `role = student`, and isolate `status = pending_verification` without opening a session when `OES_EMAIL_VERIFICATION=true`.
- **FR-02:** Authentication (`POST /auth/login`) shall verify credentials via bcrypt, enforce constant-time hashing on non-existent accounts, reject non-active accounts (`403`), enforce Redis progressive lockouts (`60s`/`300s`/`900s`), and gate MFA-enrolled users via 5-minute `/auth/mfa/challenge`.
- **FR-03:** Privileged admin mutations (`release`, `withhold`, `void`, `suspend`, `reactivate`, `deactivate`, `createAdmin`, ops sweeps, MFA recovery regeneration/disable) shall require 15-minute `sudo` confirmation (`POST /me/confirm-access`).

### 2.2 Question Bank & CSV Ingestion
- **FR-04:** Administrators shall create, filter, update, archive, restore, and safely delete unreferenced MCQs (`Questions referenced by published versions reject deletion with 409`).
- **FR-05:** CSV import (`POST /admin/questions/import`) shall support `multipart/form-data` (`file <= 2 MiB`, `.csv`/`.txt` MIME, NUL-byte free) or JSON string payload, enforce a 500-row batch ceiling, detect in-batch & DB duplicates, support Dry Run preview, and commit transactionally. Exports shall neutralize formula injection triggers (`CsvSanitizer`).

### 2.3 Versioned Examination Lifecycle & Analytics
- **FR-06:** Draft edits on an exam create at most one `draft` version (`draft_lock_key` unique); `publish` validates positive marks, snapshots every question/option/answer key into `exam_version_questions`, and freezes `exam_versions` immutably.
- **FR-07:** Admins can close, reopen, archive, configure availability windows (`available_from` < `available_until`, `hard_cutoff`, `max_attempts`), and generate item difficulty + top/bottom 27% discrimination reports.

### 2.4 Timed Examination Execution & Auto-Scoring
- **FR-08:** `AttemptStartService` shall verify exam availability, remaining retry quota (excluding `voided` attempts), enforce single active attempt via `active_key`, stamp server UTC `expires_at` (`min(started_at + duration, available_until)` if `hard_cutoff`), dispatch `FinalizeAttemptAtDeadline`, and issue a tab lease token.
- **FR-09:** Answer saves (`PUT .../answers/{aq}`) shall validate question-to-attempt ownership, active lease hash, `expires_at + 2s` grace, and `base_revision` optimistic locking (`409 ANSWER_CONFLICT` on mismatch).
- **FR-10:** Finalization (`AttemptFinalizationService`) shall acquire an InnoDB `FOR UPDATE` row lock, score answers deterministically (`ScoreCalculator`), emit one immutable `Result`, and clear `active_key`. Overdue attempts auto-finalize via queued jobs or scheduled `attempts:reconcile-overdue`.

---

## 3. External Interface Requirements

- **User Interface:** Responsive React 19 SPA with WCAG 2.2 Level AA contrast in Light (`#F7F8F6`) and Dark (`#11151C`) themes, keyboard-accessible Radix dialogs/tabs/selects, and `prefers-reduced-motion` compliance.
- **HTTP API Contract:** JSON REST under `/api/v1/*` specified in [`docs/api/openapi.yaml`](api/openapi.yaml), stateful Sanctum cookies + CSRF, `Idempotency-Key` deduplication on non-idempotent POSTs, and `AbortSignal` request cancellation in TanStack Query.

---

## 4. Non-Functional Requirements

| Category | Requirement | Verified Implementation |
| --- | --- | --- |
| **Security & Authorization** | Enforce role middleware + object-level Policies; strip answer keys from student payloads; escape SQL `LIKE` metacharacters (`%`, `_`); append-only audit logs | Verified across `EndpointAuthorizationTest`, `HeadersAndAuthorizationTest`, `SecurityHardeningAndIntegrationTest` |
| **Data Integrity** | Zero duplicate active attempts; zero duplicate results under parallel submit; immutable published exam snapshots and finalized scores | Verified in `MySqlIntegrityAndConcurrencyTest` (`SELECT ... FOR UPDATE`, FKs, unique indexes) |
| **Accessibility** | WCAG 2.2 Level AA (`0` critical/serious `axe-core` issues) across Light & Dark themes and desktop/mobile viewports | Verified in `a11y.spec.ts`, `student.spec.ts`, `admin.spec.ts` |
| **Reliability & Offline Resilience** | Tolerate dropped internet and browser reload mid-exam without losing unsynced selections; prevent dual-tab overwrite | Verified in `AttemptResilience.test.tsx`, `resilience.spec.ts` (`BroadcastChannel` + `sessionStorage`) |
| **Observability** | Correlate every request & log via UUID `X-Request-Id`; redact sensitive keys and mask IPs in `audit_logs` | Verified in `AuditLoggerTest`, `HeadersAndAuthorizationTest` |
