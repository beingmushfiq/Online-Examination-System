# Viva / Defense Preparation Guide

**System:** Online Examination System (`Laravel 13 + React 19 + TypeScript + MySQL 8.0 + Redis 7`)  
**Team:** Khandaker Mostafizur Rahman (`2233081416`), Noorjahan Khatun (`2233081401`), Sumaiya (`2241081241`)

---

## 1. Two-Minute Project Elevator Pitch

> "We built an academically rigorous **Online Examination System** designed around a strict rule: **the server is the single source of truth for time, versions, grading, and access.** Rather than trusting browser timers or mutable database rows, publishing an exam freezes all questions and answers into immutable snapshots (`exam_versions` and `exam_version_questions`). When a student starts an exam, the server stamps an authoritative UTC deadline, enforces single-active-tab leases paired with `BroadcastChannel`, queues selections locally during offline drops with optimistic revision checks, and finalizes attempts under MySQL `FOR UPDATE` row locks so duplicate submissions can never generate duplicate results. On top of Sanctum stateful cookies and Policy authorization, Admin Studio enforces TOTP MFA, 15-minute Sudo confirmation, `Idempotency-Key` deduplication, OWASP CSV sanitization, and item-level psychometric analytics — all verified by **71 backend Pest tests on real MySQL/Redis**, **41 Vitest tests**, **Larastan Level 6**, and **11 Playwright + axe-core E2E workflows**."

---

## 2. Live Defense Demo Flow (Local Seeded Accounts)

1. **Public Showcase (`/`, Light & Dark):** Toggle Dark Mode cleanly via the header circular theme button and demonstrate the dual-workspace interactive switcher.
2. **Student Exam & Resilience Flow (`toufiq@gmail.com` / `12345678`):** Sign in as `Khandaker Mostafizur Rahman` (`2233081416`) -> open `CSE-301` -> show briefing rules & disabled start button until checkbox -> start exam -> answer Q1 & Q2 -> show live `Saved` sync status & countdown -> submit and show released transcript.
3. **Admin Governance & MFA/Sudo (`admin@gmail.com` / `12345678`):** Sign in as `Super Admin` -> inspect Question Bank & CSV Dry-Run validation -> inspect 5-step Exam Builder & psychometric analytics (`ExamAnalyticsPage`) -> open **Students & Admins** -> click **Profile** on Toufiq -> demonstrate **Results -> Examination Attempts** & Sudo re-authentication prompt (`SudoModal`) -> inspect **Audit Logs** & **Operations Console**.

---

## 3. Likely Viva Questions & Exact Technical Answers

### Architecture & Concurrency
1. **Q: Why separate `exams`, `exam_versions`, and `exam_version_questions` instead of attaching questions directly to `exams`?**  
   **A:** Direct relations break historical fairness: editing or deleting a question alters the prompt or correct answer of already-graded exams. Freezing snapshots on `publish()` ensures historical attempts and analytics always reference exact question text, choices, and marks active at attempt start. How do we enforce at most one active draft per exam? Via a stored generated unique column `draft_lock_key` on `exam_versions`.

2. **Q: How do you prevent a student from opening two active attempts or submitting twice concurrently?**  
   **A:** Two layers: `exam_attempts.active_key` stores `"{user_id}:{exam_id}"` while `status = 'in_progress'` and becomes `NULL` on terminal transition, preventing concurrent starts at the MySQL index level. During finalization (`AttemptFinalizationService`), we wrap scoring in `DB::transaction` with `SELECT ... FOR UPDATE` on the attempt row plus `UNIQUE(attempt_id)` on `results`, returning the existing result idempotently if already finalized.

3. **Q: Why use both delayed queue jobs (`FinalizeAttemptAtDeadline`) AND `attempts:reconcile-overdue` Cron sweeps?**  
   **A:** If a student closes their browser before time expires, client auto-submit cannot fire. The delayed job handles prompt deadline finalization, while the minute-level cron command guarantees eventual finalization even if a queue worker was temporarily restarted or delayed.

4. **Q: How does single-tab locking work without kicking students out permanently if their tab crashes?**  
   **A:** `AttemptLeaseService` issues a 48-char random lease token stored as a SHA-256 hash (`lease_token_hash`) with a 40s heartbeat TTL. Same-browser peer tabs receive instant `BroadcastChannel` notifications to lock out stale views (`attemptQueue.ts`), while an explicit `Take Over Session` (`takeover: true`) generates a new hash cleanly invalidating the prior tab (`409 LEASE_LOST`).

### Security & Integration Hardening (Phase 9)
5. **Q: Why use Sanctum stateful cookies instead of JWT/Bearer tokens in `localStorage`?**  
   **A:** Any JavaScript-readable storage (`localStorage`/`sessionStorage`) is vulnerable to XSS exfiltration. `HttpOnly`, `SameSite=Lax` encrypted session cookies combined with `XSRF-TOKEN` double-submit CSRF checks protect credentials automatically in browser environments.

6. **Q: How do you prevent answer keys from leaking before exam results are released?**  
   **A:** Student API endpoints use `StudentAttemptResource` and `StudentResultResource` instead of shared admin serializers. `correct_answer` and `explanation` are completely excluded from exam/attempt payloads and only attached inside `StudentResultResource` when `ResultVisibilityService::canViewAnswerKey()` confirms the result is `released`, `show_correct_answers` is true, **and** the exam window has ended.

7. **Q: What did your Phase 9 API & Security Enforcement Audit add?**  
   **A:** Eight concrete hardenings (`F-01`–`F-08`): (1) `ImportQuestionsCsvRequest` validating `.csv`/`.txt` MIME, `2 MiB` limit, and binary NUL-bytes with `FormData` multipart upload; (2) portable `SqlLike` wildcard escaping (`ESCAPE '!'`) across all 7 search endpoints; (3) typed `FilterQueryRequest` FormRequests so bad query dates return `422` instead of `500`; (4) Redis/Cache-backed `EnforceIdempotencyKey` middleware deduplicating retried `POST`s; (5) explicit Laravel Policies inside Admin controllers alongside middleware; (6) guarding `AuthController::register` against logging in `pending_verification` users; (7) fixing `AdminOperationsController` config keys and wiring Student Profile & Active Attempts Void flows; and (8) host-agnostic `SESSION_DOMAIN=null` + React Query `AbortSignal` & `Blob` JSON error decoding.

8. **Q: How do you mitigate CSV formula injection (`CWE-1236`)?**  
   **A:** `CsvSanitizer::sanitizeCell()` trims leading control characters and prefixes values starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with a single quote (`'`) before emitting CSV exports via `fputcsv()`.

### Frontend Engineering & Accessibility
9. **Q: Why did the UI require semantic `--oes-accent-fg` / `--oes-danger-fg` tokens in Dark Mode?**  
   **A:** Lightening button backgrounds (`#6D8BFF`, `#EB6B65`) in Dark Mode caused white text contrast to drop below `4.5:1` (`axe-core` flagged `color-contrast`). Dedicated foreground tokens (`#0D1321` / `#180908`) guarantee WCAG 2.2 Level AA compliance across both themes.

10. **Q: What happens when a student loses internet mid-exam and clicks an option twice before reconnecting?**  
    **A:** `attemptQueue.ts` stores only the latest `selectedOption` per question in tab-scoped `sessionStorage` while preserving the **earliest unsynced `baseRevision`**. On reconnect, sequential flush replays against the exact server revision, preventing false `409 ANSWER_CONFLICT` errors.
