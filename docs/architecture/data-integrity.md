# Data Integrity, Concurrency & Time Architecture

**Status:** Baseline Design (Phase 0)

## 1. Database-Enforced Invariants (MySQL 8.0 InnoDB)

| Invariant | Mechanism |
|---|---|
| No duplicate email accounts | `UNIQUE(users.email)` |
| No sequential ID exposure | `UNIQUE(public_id CHAR(26))` ULID route keys on all exposed entities |
| At most 1 draft version per exam | Generated stored column `draft_lock_key` with `UNIQUE` index on `exam_versions` |
| Unique question placement per version | `UNIQUE(exam_version_id, question_id)` and `UNIQUE(exam_version_id, sort_order)` |
| At most 1 active attempt per student per exam | Nullable `active_key = "{user_id}:{exam_id}"` with `UNIQUE` index on `exam_attempts` (cleared to `NULL` on terminal transition) |
| Unique attempt numbering | `UNIQUE(user_id, exam_id, attempt_number)` |
| At most 1 answer per attempt question | `UNIQUE(attempt_answers.attempt_question_id)` |
| At most 1 result per attempt | `UNIQUE(results.attempt_id)` |
| Historical integrity against deletion | `ON DELETE RESTRICT` on `questions`, `exam_versions`, `exam_version_questions`, `exam_attempts`, `users` |
| Published version immutability | Eloquent `updating` / `deleting` model guard throwing `ImmutableVersionException` |
| Immutable finalized scores | Eloquent `updating` guard on `results` blocking edits to score/marks/percentage/counts |
| Append-only audit trail | `audit_logs` has no `updated_at`; model throws on `updating` and `deleting` |

## 2. Time & Timezone Strategy

- **Storage:** MySQL connection runs `SET time_zone = '+00:00'`; Laravel runs `APP_TIMEZONE=UTC`. All persisted timestamps are UTC.
- **Authority:** All deadline comparisons (`AttemptStartService`, `AnswerService`, `AttemptFinalizationService`) evaluate server UTC time (and DB `NOW(6)` inside finalization transactions). Client clocks are never trusted.
- **Display:** `OES_DISPLAY_TIMEZONE` defaults to `Asia/Dhaka` and is exposed in `GET /api/v1/me` metadata so the SPA formats all dates consistently.
- **Countdown Skew Compensation:** Every attempt payload includes `meta.server_time`. The React timer computes `clockOffsetMs = serverTime - Date.now()` and recalculates on every heartbeat/refetch, preventing drift from incorrect student device clocks.
