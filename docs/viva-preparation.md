# Academic Viva Defense & Presentation Preparation Guide

**Project:** Online Examination System (Production-Grade Full-Stack Web Application)  
**Department:** Computer Science & Engineering  
**Project Team:**
- Khandaker Mostafizur Rahman (`2233081416`)
- Noorjahan Khatun (`2233081401`)
- Sumaiya (`2241081241`)

---

## 1. Two-Minute Project Introduction Script

> "Good morning, respected panel members. Today we present our Computer Science & Engineering project: the **Online Examination System**, a full-stack web application designed around our formal UML specification using **Laravel 13**, **React 19 with TypeScript**, **MySQL 8.0**, and **Redis**.
>
> Rather than treating an online exam as a basic CRUD quiz, we engineered the system for **examination integrity, concurrency safety, and verifiable security**. Specifically, published examinations freeze immutable snapshots (`exam_versions` and `exam_version_questions`) so later admin edits never invalidate historical student results. Active exams run against server-authoritative UTC deadlines with a single active-tab lease (`BroadcastChannel` coordination), optimistic answer-revision concurrency, an offline answer queue with automatic reconnect flushing, and idempotent MySQL row-locked finalization (`FOR UPDATE` + unique `attempt_id`) so double submissions never create duplicate results.
>
> On the security side, authentication uses `HttpOnly` Sanctum session cookies with CSRF protection, mandatory Administrator TOTP Multi-Factor Authentication, and 15-minute Sudo re-authentication for destructive governance actions. Answer keys are structurally omitted from student API resources at all times unless visibility rules explicitly permit post-window review.
>
> The system is verified by a multi-layered quality gate: **64 Pest backend tests** (`448` assertions) running on real MySQL 8.0 and Redis, **Larastan Level 6** (`133` files cleanly analyzed), **31 Vitest + React Testing Library frontend tests**, **10 Playwright end-to-end tests with `axe-core` WCAG 2.2 AA scans** across both Light and Dark themes, dependency and OpenAPI 3.1 audits, and an automated GitHub Actions CI pipeline."

---

## 2. Five-Minute Panel Presentation Outline

1. **0:00–0:45 | Problem Statement & UML Foundation:** Contrast typical naive quiz apps (client timers, mutable questions, answer keys leaked in JSON) with the academic requirements in [Online_Examination_System_UML_Diagrams.pdf](uml/original/Online_Examination_System_UML_Diagrams.pdf) (`docs/uml/original/`). Highlight full traceability (`UML-01`..`UML-12`) + technical enhancements (`ENH-01`..`ENH-11`) + advanced features (`ADV-01`..`ADV-11`).
2. **0:45–1:45 | System Architecture & Immutable Versioning:** Show ERD (`users`, `categories`, `questions`, `exams`, `exam_versions`, `exam_version_questions`, `exam_attempts`, `attempt_questions`, `attempt_answers`, `results`, `notifications`, append-only `audit_logs`). Explain why `exam_version_questions` copies question prompts, options, and keys at publish time (`D5`).
3. **1:45–2:50 | Exam Engine Resilience & Timing Integrity:** Walk through `expires_at = min(started_at + duration, available_until)`, the 2-second grace window strictly for answer saves, active-tab lease + `base_revision` optimistic locking, offline queue recovery, delayed `FinalizeAttemptAtDeadline` job, and minute-level `attempts:reconcile-overdue`.
4. **2:50–3:45 | Security Architecture (ASVS 5.0.0):** Walk through Sanctum `HttpOnly` cookies + CSRF, Redis progressive login lockout, Admin TOTP MFA + recovery codes, 15-minute Sudo elevation, OWASP CSV formula injection neutralization (`CsvSanitizer`), and strict answer-key omission in `StudentResultResource`.
5. **3:45–4:30 | Testing, Accessibility & Production Readiness:** Summarize the 4-layer testing pyramid (64 Pest + MySQL/Redis concurrency tests, 31 Vitest, 10 Playwright + Light/Dark WCAG 2.2 AA `axe-core`), backup/restore drill (`backup-mysql.ps1`/`.sh`), `k6` load suite, and Ubuntu 24.04 Nginx/PHP-FPM/Supervisor/Cron deployment blueprints.
6. **4:30–5:00 | Live Demonstration Handoff & Q&A.**

---

## 3. Step-by-Step Live Demonstration Script

1. **Public & Theme Toggle (`/`)**: Open landing page, demonstrate Light-first editorial typography and click the top-right Theme Toggle (`Moon`/`Sun`) to show persistent Dark Theme (`localStorage` + `data-theme="dark"`).
2. **Student Registration (`/register`)**: Register a new student -> automatically assigned `role = student`, `status = active` -> lands on Student Dashboard (`/student`).
3. **Catalogue & Briefing (`/student/exams`)**: Filter published examinations, open exam briefing, review duration/negative-marking/max-attempts rules, check acknowledgment, click **Begin Examination**.
4. **Resilient Exam Runner (`/student/attempts/:id`)**:
   - Show server-synced countdown (`HH:MM:SS`), question navigator palette, flagging, and immediate `Saved` persistence indicator.
   - *(Optional live demo)* Toggle browser Offline in DevTools, select an option (shows `queued offline`), restore Online -> automatic sync flush -> `Saved`.
   - Reload browser (`F5`) -> answer selections and server countdown recover cleanly.
5. **Submission & Result Isolation**: Click **Submit** -> confirm -> view immediate score (`StudentResultDetailPage`) showing withheld answer keys (`Answer keys withheld by exam policy`).
6. **Admin Studio (`/login` -> MFA -> `/admin`)**:
   - Sign in as Admin (`admin@oes.local`), pass TOTP 6-digit MFA challenge.
   - Show **Question Bank (`/admin/questions`)**: dry-run CSV import validation, edit an existing question prompt used by the previous exam, and show **Results (`/admin/results`) -> Inspect** still displays the original snapshot prompt verbatim!
   - Show **Sudo Governance**: release a held result -> `SudoModal` prompts for password + TOTP -> action retries automatically and triggers a database notification for the student.
   - Show **Exam Item Analytics (`/admin/exams/:id/analytics`)** & **Operations Monitor (`/admin/ops`)** (`MySQL Healthy`, `Redis Healthy`, queue depth, overdue reconciliation sweep).

---

## 4. Viva Examination Q&A (42 Questions & Model Answers)

### Section A — UML, Domain Modeling & Traceability

1. **Q: How did you preserve the original UML diagrams while building production features?**
   **A:** Every actor (`Student`, `Admin`, `User`) and core entity (`Exam`, `Question`, `Result`) from `Online_Examination_System_UML_Diagrams.pdf` is mapped in `docs/requirements-traceability.md` (`UML-01`..`UML-12`). Necessary production additions (immutable `exam_versions`, `attempt_answers`, `categories`, `audit_logs`) are explicitly categorized under `ENH-01`..`ENH-11` and `docs/uml-changes.md` so the academic baseline is never silently altered.

2. **Q: Why use a `users` table with `UserRole` enum (`student`/`admin`) instead of separate `students` and `admins` tables?**
   **A:** In the UML Class Diagram, `Student` and `Admin` inherit authentication and profile attributes from `User`. Single-table role typing avoids duplicate credential stores, unifies Sanctum authentication, simplifies session revocation (`sessions`), and prevents privilege escalation bugs caused by an account existing in both tables.

3. **Q: Why does `exam_versions` exist separately from `exams`?**
   **A:** An exam's identity, URL slug, availability window, and lifecycle status live on `exams`, whereas its immutable academic definition (title, instructions, duration, marking rules, and question set) lives on `exam_versions`. This allows instructors to draft version 2 cleanly without mutating version 1 attempts that students already completed or are actively taking.

4. **Q: Why does `exam_version_questions` copy question prompts, options A–D, and correct answers instead of just referencing `question_id`?**
   **A:** Referencing `question_id` alone would cause historical results and in-progress exams to change retroactively if an admin later edits a typo, updates an answer key, or archives a question. Copying snapshots at publish time guarantees historical auditability (`E2E-014`).

5. **Q: Why use both numeric `id` primary keys internally and ULID `public_id` in URLs/APIs?**
   **A:** Auto-increment `BIGINT` primary keys keep InnoDB clustered indexes compact and fast for joins, while ULID `public_id` route keys prevent sequential enumeration of student attempts, results, and exam counts via URLs.

6. **Q: What happens if a category still has questions when an admin tries to delete it?**
   **A:** `questions.category_id` uses `ON DELETE RESTRICT` in MySQL and explicit service validation returning `409 Conflict`, preventing accidental cascading deletion of bank items or dangling foreign keys.

### Section B — Timing, Exam Engine & Concurrency

7. **Q: How is the exam timer secured against client clock manipulation or browser sleep?**
   **A:** The frontend never computes or enforces the authoritative deadline. When an attempt starts, `AttemptStartService` records UTC `started_at` and computes `expires_at = min(started_at + duration_minutes, available_until)` (when `hard_cutoff` is enabled). Every API request compares `now('UTC')` against stored `expires_at`. The UI countdown simply renders server-synced time offsets and polls `GET /attempts/{id}` / triggers `client_timer` auto-submit at zero.

8. **Q: Why is there a 2-second grace window on `expires_at`, and why does it NOT apply to extending results?**
   **A:** In-flight `PUT /answers/{aq}` requests submitted right as the clock hits zero may encounter slight TCP/TLS transit delay. `DeadlinePolicy` permits saving answers within `expires_at + 2s`, while auto-finalization always records `submitted_at = min(now, expires_at)` and rejects answers after `expires_at + 2s` with `ATTEMPT_EXPIRED`.

9. **Q: What happens if a student closes their browser before clicking Submit?**
   **A:** Two redundant mechanisms finalize the attempt automatically: (1) a delayed `FinalizeAttemptAtDeadline` Laravel queue job dispatched at attempt start (`delay($expiresAt)`), and (2) the minute-level scheduled command `php artisan attempts:reconcile-overdue` invoked by cron (plus manual admin sweep in `/admin/ops`).

10. **Q: How do you prevent duplicate results when a user clicks Submit twice rapidly or an auto-submit job races with manual submission?**
    **A:** `AttemptFinalizationService` opens a database transaction (`DB::transaction`) and acquires a pessimistic MySQL row lock (`ExamAttempt::whereKey($id)->lockForUpdate()->first()`). If `status !== in_progress`, it returns the existing result idempotently without re-grading. As a secondary structural invariant, `results.attempt_id` has a `UNIQUE` index in MySQL (`MySqlIntegrityAndConcurrencyTest` proves two parallel DB connections create at most 1 result).

11. **Q: How do you guarantee a student cannot run two concurrent `in_progress` attempts for the same exam?**
    **A:** In addition to checking in PHP inside a transaction, `exam_attempts` carries a generated/managed `active_key` unique index (`user_id:exam_id` while `in_progress`, cleared to `NULL` once finalized/voided). Even under race conditions across two HTTP workers, MySQL enforces uniqueness atomically at the storage engine level.

12. **Q: How does the system prevent silent overwrites if a student opens the same active exam in two browser tabs?**
    **A:** We combine three layers: (1) a single-active-tab server lease token (`X-Attempt-Lease` with heartbeat + explicit `Continue here` takeover), (2) a same-browser `BroadcastChannel` (`oes-attempt-{attemptId}`) that immediately places superseded tabs into read-only lock mode without waiting for the next heartbeat, and (3) per-answer optimistic concurrency (`base_revision` checked against `attempt_answers.revision`, returning `409 ANSWER_CONFLICT` on stale updates).

13. **Q: How does the offline answer queue handle intermittent Wi-Fi during an exam?**
    **A:** `attemptQueue.ts` stores unsynced selections in tab-scoped `sessionStorage` keyed by `(attemptId, questionId)`, preserving the **earliest unsynced `baseRevision`**. When the browser `online` event fires (or the student clicks `Sync now`), `StudentAttemptRunnerPage` flushes pending answers sequentially in queue order before allowing submit or clearing local entries.

14. **Q: How does randomization stay consistent if a student refreshes their browser (`F5`) mid-exam?**
    **A:** When `AttemptStartService` initializes an attempt, it permutes question order (`position`) and option display order (`option_order` array of `A..D`) using cryptographically strong `random_int()` and persists them in `attempt_questions`. Subsequent reloads read the exact persisted `attempt_questions` rows, keeping question numbers and shuffled options deterministic for that attempt while preserving canonical answer keys `A`–`D` for grading.

### Section C — Scoring, Evaluation & Governance

15. **Q: Walk through how `ScoreCalculator` computes marks, negative marking, and rounding.**
    **A:** `ScoreCalculator` iterates snapshot questions and stored answers: exact match awards `+question.marks`; explicit wrong selection deducts `-question.negative_marks` only if `negative_marking_enabled` is true; `null`/unanswered yields `0` marks (never penalized by negative marking). Total earned score uses `allow_negative_total ? sum : max(0, sum)`. Percentage is `(score / total_marks) * 100` rounded `HALF_UP` to 2 decimal places (`round(..., 2, PHP_ROUND_HALF_UP)`), and `passed` checks `score >= pass_marks`. Zero `total_marks` is rejected as an invalid exam configuration.

16. **Q: Why must voided attempts NOT count toward `max_attempts`?**
    **A:** Under Decision `D8` and `GovernanceAndResultsTest`, suspending an account voids any `in_progress` attempt (`status = voided`, reason `account_suspended`). If an admin later reinstates a cleared student, counting an uncompleted administrative void against their exam quota would unfairly lock them out; `AttemptStartService` counts only non-voided attempts (`in_progress`, `submitted`, `auto_submitted`).

17. **Q: Why is `correct_answer` NEVER sent to the React frontend during an exam or when `answer_keys_visible` is false?**
    **A:** Sending answer keys in JSON payloads or hiding them in client CSS allows any student to open Chrome DevTools Network tab and cheat. Instead, `StudentAttemptQuestionResource` omits `correct_answer` and `explanation` completely, and `StudentResultResource` includes them only when `ResultVisibilityService` returns `answer_keys_visible === true` (after release and, if configured, after `available_until` closes).

18. **Q: When an Admin updates operational settings on a published exam (e.g., closing the exam early), what happens to students currently writing it?**
    **A:** Closing an exam blocks **new** `POST /attempts` starts (`409 EXAM_NOT_AVAILABLE`), whereas students already `in_progress` continue safely until their stored `expires_at` deadline unless an admin explicitly voids an attempt or suspends an account (`D8`).

### Section D — Security Architecture & Hardening

19. **Q: Why did you choose Laravel Sanctum SPA stateful cookies instead of JWT tokens in `localStorage`?**
    **A:** Tokens stored in `localStorage` or `sessionStorage` are readable by any XSS payload. Sanctum stateful authentication stores sessions server-side (MySQL `sessions` table) and transmits an `HttpOnly`, `SameSite=Lax` (and `Secure=true` in production) session cookie paired with Laravel's `XSRF-TOKEN` cookie, blocking both token theft via JS and cross-site request forgery (`ADR-0003`).

20. **Q: How does progressive login lockout work, and what bug did you uncover with Predis during testing?**
    **A:** `LoginService` tracks failed `(email, IP)` attempts in Redis and applies progressive lockouts (`1m -> 5m -> 15m`) returning `429 RATE_LIMITED`. While testing against live Redis via Predis, we discovered `Cache::get()` returns numeric strings (like `'3'`) rather than native PHP `int`, which caused strict integer handling bugs before casting cleanly to `(int)`. Testing against real Redis caught it immediately (`DEF-001`).

21. **Q: Why do Admin endpoints require TOTP MFA AND 15-minute Sudo Mode?**
    **A:** Standard passwords can be phished or reused. Under ASVS 5.0.0 V6/V7, `RequireMfa` enforces TOTP MFA enrollment and session MFA verification on all `/api/v1/admin/*` endpoints. `RequireSudo` adds a 15-minute high-assurance elevation window (requiring fresh password + TOTP inside `SudoModal`) for sensitive actions like releasing/withholding results, voiding attempts, suspending students, creating admins, and triggering ops reconciliation sweeps.

22. **Q: How does your TOTP implementation protect against replay attacks?**
    **A:** Each successful 6-digit TOTP code verification stores a single-window replay marker in Redis keyed by `(user_id, time_slice)` so the exact same 30-second TOTP code cannot be submitted twice to authenticate a second session (`MfaAndSudoTest`).

23. **Q: Why did `AuthController::register` need `$request->hasSession()` guarding in Phase 7?**
    **A:** Laravel Sanctum's `EnsureFrontendRequestsAreStateful` middleware only attaches the session store when incoming requests carry a matching stateful `Referer`/`Origin`. Unreferenced raw API POST calls (such as security scanners or malformed clients) do not attach a session store; calling `$request->session()` unconditionally threw a `500 RuntimeException`. Checking `$request->hasSession()` eliminates unhandled 500s (`DEF-006`).

24. **Q: How do you protect admin CSV exports from Excel/LibreOffice formula injection?**
    **A:** Any cell starting with `=`, `+`, `-`, `@`, `\t`, or `\r` (even after leading control characters) can execute DDE/formulas when opened in spreadsheet software. `CsvSanitizer` prefixes such cells with a leading apostrophe (`'`) across both question exports and result exports (`CsvAndAnalyticsTest`).

25. **Q: How are audit logs protected against tampering and accidental secret leakage?**
    **A:** `AuditLog` overrides Eloquent `updating`/`deleting` model hooks to throw exceptions, enforcing append-only behavior at the application layer, while `AuditLogger` recursively redacts sensitive keys (`password`, `token`, `secret`, `code`, `lease_token`) and masks IPv4/IPv6 addresses for privacy (`AuditLoggerTest`).

26. **Q: How does your Dark Theme avoid violating strict CSP (`script-src 'self'`)?**
    **A:** Rather than placing an unhashed inline `<script>` inside `index.html`, `applyStoredTheme()` is called synchronously inside `src/main.tsx` (a Vite-bundled `'self'` module) before `createRoot().render()`. Thus the theme attribute `data-theme="dark"` applies before first React paint without needing `'unsafe-inline'` in CSP.

### Section E — Frontend Architecture, Accessibility & UX

27. **Q: Why separate TanStack Query, React Hook Form + Zod, and React Context?**
    **A:** Server state (exams, questions, attempts, results, ops health) belongs in TanStack Query for caching, deduplication, and invalidation. Complex multi-field form validation belongs in React Hook Form + Zod schemas matching Laravel rules. Only genuinely global UI preferences like Theme (`ThemeProvider`) and Toast notifications (`ToastProvider`) live in lightweight React Contexts.

28. **Q: How did you resolve WCAG 2.2 AA contrast issues when adding Dark Theme?**
    **A:** Running live `@axe-core/playwright` scans revealed that using `text-white` over dark-mode `--oes-accent` (`#6D8BFF`) and `--oes-danger` (`#EB6B65`) fell below 4.5:1 contrast, and `bg-ink text-white` brand marks became low-contrast when `--oes-ink` inverted to `#F2F4F7`. We introduced semantic `--oes-accent-fg` (`#0D1321`), `--oes-danger-fg` (`#180908`), and `text-surface` tokens in `tokens.css` and verified `0` critical/serious `axe-core` violations across Public, Student, and Admin routes in both Light and Dark modes.

29. **Q: What makes the Student Exam Runner distraction-free and accessible?**
    **A:** It hides the sidebar workspace chrome, places focusable keyboard-navigable Radix `RadioOptionGroup` choices alongside keyboard-accessible progress & palette buttons (`aria-current="true"` on the active question), supports `prefers-reduced-motion` (`MotionConfig reducedMotion="user"`), and separates `aria-live` announcements from the second-by-second visual countdown (`aria-live="off"` on clock ticks so screen readers aren't spammed every second).

### Section F — Analytics, Testing & Operations

30. **Q: How does Item-Level Psychometric Analytics calculate Difficulty (Facility) and Discrimination Index?**
    **A:** For each snapshot question on a finalized exam:
    - **Facility / Difficulty Index ($p$)** = fraction of graded attempts answering correctly (`0.00` hardest to `1.00` easiest).
    - **Discrimination Index ($D$)** = upper cohort pass rate ($U_{27\%}$, or top half on small cohorts) minus lower cohort pass rate ($L_{27\%}$ / bottom half) on that question. Values near $+1.0$ indicate strong separation between high and low performers, whereas negative $D$ flags ambiguous distractors or miskeyed items.

31. **Q: Why run Pest integration tests against real MySQL 8.0 and Redis instead of in-memory SQLite?**
    **A:** SQLite handles foreign key enforcement differently by default, lacks MySQL InnoDB row-level `SELECT ... FOR UPDATE` semantics, and does not exercise our MySQL generated/unique `active_key` or Predis string-counter quirks. Running Pest directly against isolated `oes_test` MySQL 8.0 and Redis catches real engine behavior.

32. **Q: What caused `admin.spec.ts` to time out before Phase 7 tuning, and how do you inspect E2E flakiness?**
    **A:** Combining the full Phase 3 + Phase 6 admin workflow AND 10 full-page `AxeBuilder` DOM scans in a single Playwright test exceeded the default 30s timeout (~33s actual execution). Raising that multi-screen suite test timeout cleanly (`90_000ms`) and adding explicit transition settling after dark-theme switches stabilized all 10 specs consistently at `~1.5m`.

33. **Q: Why did our initial 8-worker concurrency benchmark trigger `429` before adjusting test strategy?**
    **A:** Because `throttle:register` enforces `10 requests/hour/IP` in `AppServiceProvider`, repeated test runs from `127.0.0.1` exhausted the per-IP registration quota. That validated our Redis rate limiter under load and confirmed that multi-VU single-IP load tests (`load/exam-load-test.js`) should use `-e AUTH_MODE=login` against pre-seeded candidate accounts.

34. **Q: What did you observe from running MySQL backup and restore verification (`backup-mysql.ps1`)?**
    **A:** Dumping `oes_dev` (`42.74 KB`) with `--single-transaction --routines --triggers --events` produced SHA-256 `cbf223...09b48c` and caught a bug in our first verification script draft (`attempts` instead of `exam_attempts` — `DEF-005`). Once fixed, restoring into isolated `oes_dev_restore_verify` matched exact row counts (`users=3, exams=1, questions=6, exam_attempts=0, results=0`) cleanly before dropping the temporary schema.

35. **Q: Why use Supervisor + Cron rather than relying on a web request to finalize overdue exams?**
    **A:** Relying on student requests to finalize overdue exams fails whenever a student closes their browser before submitting. Supervisor keeps persistent `queue:work` processes alive for scheduled `FinalizeAttemptAtDeadline` jobs, and Cron triggers `schedule:run` every minute so `attempts:reconcile-overdue` guarantees deterministic cleanup even if a queue job was lost or delayed.

36. **Q: What is `GET /api/v1/health/ready` checking compared to `/health/live`?**
    **A:** `/health/live` returns `200 OK` immediately if PHP-FPM can execute Laravel HTTP bootstrap, whereas `/health/ready` actively executes a MySQL `SELECT 1` probe and Redis cache/ping probe so load balancers or deployment scripts detect broken backing services immediately without returning stack traces (`APP_DEBUG=false`).

37. **Q: How are errors standardized across the REST API?**
    **A:** All controllers and exception handlers return a unified envelope via `ApiResponse` (`success`, `message`, `data`, `errors`, `meta.request_id`, `meta.server_time`), capturing `X-Request-Id` on every request so frontend `ErrorState` components can display support reference IDs matching backend structured logs without exposing stack traces.

38. **Q: Why avoid HTML/rich-text editors for MCQ questions in this release (`D6`)?**
    **A:** Plain text removes stored XSS vectors completely in exam prompts and distractors without needing heavy HTML sanitizer AST parsers across both PHP and React, aligning with the original UML schema (`question_text`, `option_a..d` strings). Code formatting stays monospace/plain-text safe.

39. **Q: If a future version needs LaTeX math or image-based diagrams inside questions, how does the architecture accommodate it?**
    **A:** Version 2+ migrations can add a nullable `media_asset_id` / structured content type to `questions` and `exam_version_questions`, serving immutable uploaded media behind signed URLs and rendering math safely via KaTeX without evaluating raw user HTML.

40. **Q: How is the repository structured to support CI quality gates on every commit?**
    **A:** `.github/workflows/ci.yml` runs 5 parallel jobs on every push/PR: `Backend (PHP 8.4)`, `Backend (PHP 8.5)` (`pint --test`, `phpstan` L6, Pest on live MySQL 8.0 + Redis 7 services), `Frontend` (ESLint + `jsx-a11y`, `tsc -b --noEmit`, Vitest, Vite build), `Security & Spec Audits` (`composer audit`, `npm audit --audit-level=high`, Redocly OpenAPI 3.1 lint, Gitleaks secret scan), and `E2E & Accessibility` (Playwright Chromium + `axe-core` against live built SPA & Laravel API).

41. **Q: What security and performance verification steps remain for a newly provisioned public staging/production VPS?**
    **A:** Because `k6` and `OWASP ZAP` binaries were not installed locally and no public VPS host/domain secrets have been supplied yet, once the target Ubuntu 24.04 VPS is provisioned and `.github/workflows/deploy.yml` secrets are configured, the operator runs: (1) `k6 run -e AUTH_MODE=login load/exam-load-test.js` against multi-worker PHP-FPM to verify `<350ms` `p(95)` SLAs under concurrent VUs, and (2) an OWASP ZAP Baseline scan against the HTTPS staging domains.

42. **Q: Which parts of the project is each team member able to explain in depth?**
    **A:** Every member owns cross-cutting knowledge of the full lifecycle (`UML -> DB -> API -> UI -> Test`), while dividing primary demonstration focus cleanly across: (1) Backend Domain Services, MySQL Concurrency & Scheduling (`ScoreCalculator`, `ExamPublicationService`, `AttemptFinalizationService`, `attempts:reconcile-overdue`), (2) Authentication, Security Hardening, MFA/Sudo, OWASP CSV & DevOps (`LoginService`, `MfaController`, `CsvSanitizer`, `deploy/`, CI/CD), and (3) Editorial Frontend Architecture, Resilient Exam Runner, Accessibility & Analytics (`StudentAttemptRunnerPage`, `attemptQueue`, `ExamBuilderPage`, `ExamAnalyticsPage`, `ThemeProvider`, Playwright + Vitest suites).
