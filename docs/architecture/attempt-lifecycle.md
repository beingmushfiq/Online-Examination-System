# Attempt Lifecycle, Timing & Concurrency Specification

**Status:** Baseline Design (Phase 0 — Implemented in Phase 2, 4 & 5)

## 1. Starting or Resuming an Attempt (`AttemptStartService`)

Executed inside `DB::transaction`:
1. Lock the student's `users` row (`SELECT ... FOR UPDATE`) to serialize concurrent start requests from the same user.
2. Verify `user.status === AccountStatus::Active`.
3. Verify `exam.status === ExamStatus::Published` and `ExamAvailability::isOpen($exam, $now)` is `true`.
4. Check for an existing `in_progress` attempt for `(user_id, exam_id)`:
   - If found and `now >= expires_at`, trigger `AttemptFinalizationService` first, then re-evaluate attempt count.
   - If found and `now < expires_at`, return that active attempt (idempotent resume).
5. Count attempts for `(user_id, exam_id)` where `status != 'voided'`. If `count >= exam.max_attempts`, reject with `409 MAX_ATTEMPTS_REACHED`.
6. Compute authoritative timestamps from DB UTC clock:
   - `started_at = $now`
   - `raw_deadline = $startedAt->addMinutes($version->duration_minutes)`
   - `expires_at = ($exam->hard_cutoff && $exam->available_until) ? min($rawDeadline, $exam->available_until) : $rawDeadline`
   - Reject if `expires_at <= started_at` (`409 EXAM_UNAVAILABLE`).
7. Insert `exam_attempts` with `active_key = "{$userId}:{$examId}"`, `attempt_number = max(attempt_number) + 1`, and an initial random lease token (SHA-256 hashed in `lease_token_hash`, `lease_expires_at = now + 40s`).
8. Generate `attempt_questions` referencing `exam_version_questions`:
   - If `shuffle_questions`: Fisher–Yates shuffle using `random_int()`.
   - If `shuffle_options`: permute `['A','B','C','D']` per question using `random_int()`, stored in `option_order` (e.g., `CADB`); otherwise `ABCD`.
9. Commit transaction.
10. `afterCommit()`: dispatch `FinalizeAttemptAtDeadline::dispatch($attempt->id)->delay($expiresAt->addSeconds(3))`.

## 2. Multi-Tab Lease & Answer Revision Protocol

- **Lease:**
  - Active tab sends `X-Attempt-Lease: <raw-token>` on every answer save and heartbeats `PUT /api/v1/student/attempts/{attempt}/lease` every `15s` (extending `lease_expires_at` to `now + 40s`).
  - A second tab attempting to acquire a lease while another lease is unexpired receives `409 LEASE_HELD`. Clicking **"Continue here"** sends `POST .../lease { takeover: true }`, rotating `lease_token_hash` so the prior tab immediately receives `409 LEASE_LOST` on its next heartbeat/save (and also via same-browser `BroadcastChannel`).
- **Answer Save (`AnswerService`):**
  - Request: `PUT /api/v1/student/attempts/{attempt}/answers/{attemptQuestion}` with `{ selected_option: 'A'|'B'|'C'|'D'|null, base_revision: int }`.
  - Reject if attempt is terminal (`409 ATTEMPT_FINALIZED`) or `now > expires_at + 2s` (`409 ATTEMPT_EXPIRED`).
  - Lock `attempt_answers` row (or create with `revision = 0`).
  - If `base_revision === current.revision`: save `selected_option`, set `revision = current.revision + 1`, `answered_at = now`, return `200`.
  - If `base_revision === current.revision - 1` and `selected_option === current.selected_option`: idempotent replay of prior confirmed write → return `200`.
  - Otherwise: return `409 ANSWER_CONFLICT` containing `{ current_selected_option, current_revision }` so the client reconciles without silent overwrite.

## 3. Atomic Finalization (`AttemptFinalizationService`)

Single code path invoked by: (a) manual student submit, (b) browser countdown zero, (c) `FinalizeAttemptAtDeadline` queued job, (d) minute-level `attempts:reconcile-overdue` command.

1. `DB::transaction`: `ExamAttempt::whereKey($attemptId)->lockForUpdate()->firstOrFail()`.
2. If actor-initiated, verify `$attempt->user_id === $actor->id`.
3. If `$attempt->status` is `submitted` or `auto_submitted`, load existing `Result` and return idempotently (`200`).
4. If `$attempt->status === voided`, throw `AttemptVoidedException` (`409`).
5. Query authoritative DB clock `NOW(6)`.
6. Determine finalization status & effective `submitted_at`:
   - If trigger is `manual` AND `now < expires_at`: `status = 'submitted'`, `submitted_at = now`.
   - Otherwise: `status = 'auto_submitted'`, `submitted_at = expires_at` (never a delayed worker execution timestamp).
7. Load `attempt_questions` joined with `exam_version_questions` (`correct_answer_snapshot`, `marks_snapshot`, `negative_marks_snapshot`) and `attempt_answers`.
8. Evaluate via pure `ScoreCalculator`:
   - Correct → `+marks`
   - Wrong → `-negative_marks` (when `negative_marking_enabled`) else `0.00`
   - Unanswered (`null`) → `0.00`
   - `raw_score = SUM(marks_awarded)`
   - `final_score = version.score_floor_zero ? max(0.00, raw_score) : raw_score`
   - `percentage = round((final_score / version.total_marks) * 100, 2, PHP_ROUND_HALF_UP)`
   - `passed = final_score >= version.pass_marks`
9. Persist per-answer `is_correct` and `marks_awarded`.
10. Determine initial `ResultVisibility` from `version.result_release_policy` (`immediate` → `released`, otherwise `pending_release`).
11. Insert `results` row (protected by `UNIQUE(attempt_id)`).
12. Update `exam_attempts`: `status`, `submitted_at`, `finalized_at = now`, `finalization_reason`, `active_key = NULL`, `lease_token_hash = NULL`, `lease_expires_at = NULL`.
13. Commit transaction; dispatch notification if `released`.
