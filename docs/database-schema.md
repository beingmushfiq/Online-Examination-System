# Database Schema & Data Dictionary

**Status:** Baseline Design (Phase 0 — Phase 1 tables implemented first, Phase 2 tables next)
**Engine:** MySQL 8.0 InnoDB, `utf8mb4_unicode_ci`, UTC session timezone (`+00:00`).

## Entity-Relationship Diagram

```mermaid
erDiagram
  users ||--o{ questions : "creates"
  users ||--o{ exams : "creates"
  users ||--o{ exam_attempts : "takes"
  users ||--o{ results : "owns"
  users ||--o{ audit_logs : "performs"
  categories ||--o{ questions : "groups"
  exams ||--o{ exam_versions : "versions"
  exam_versions ||--o{ exam_version_questions : "snapshots"
  questions ||--o{ exam_version_questions : "source"
  exam_versions ||--o{ exam_attempts : "governs"
  exam_attempts ||--o{ attempt_questions : "presents"
  exam_version_questions ||--o{ attempt_questions : "references"
  attempt_questions ||--o| attempt_answers : "answer"
  exam_attempts ||--o| results : "evaluates_to"
```

## Core Tables

### 1. `users` (Phase 1)
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `BIGINT UNSIGNED` | PK, AUTO_INCREMENT |
| `public_id` | `CHAR(26)` | UNIQUE, ULID |
| `name` | `VARCHAR(120)` | NOT NULL |
| `email` | `VARCHAR(255)` | UNIQUE, NOT NULL |
| `password` | `VARCHAR(255)` | Hashed (bcrypt/argon2id), hidden |
| `role` | `ENUM('student','admin')` | DEFAULT `'student'`, never mass-assignable |
| `status` | `ENUM('pending_verification','active','suspended','deactivated')` | DEFAULT `'active'`, never mass-assignable |
| `email_verified_at` | `TIMESTAMP NULL` | Nullable |
| `mfa_secret` | `TEXT NULL` | Encrypted cast, hidden |
| `mfa_confirmed_at` | `TIMESTAMP NULL` | Non-null when TOTP active |
| `mfa_recovery_codes` | `TEXT NULL` | Encrypted JSON of hashed codes, hidden |
| `status_reason` | `VARCHAR(500) NULL` | Mandatory on suspend/deactivate |
| `status_changed_at` | `TIMESTAMP NULL` | Last status transition UTC |
| `status_changed_by` | `BIGINT UNSIGNED NULL` | FK `users(id)` ON DELETE SET NULL |
| `last_login_at` | `TIMESTAMP NULL` | Last authenticated login UTC |
| `remember_token` | `VARCHAR(100) NULL` | Session remember token |
| `created_at` / `updated_at` | `TIMESTAMP` | UTC |

### 2. `audit_logs` (Phase 1)
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `BIGINT UNSIGNED` | PK |
| `public_id` | `CHAR(26)` | UNIQUE, ULID |
| `actor_id` | `BIGINT UNSIGNED NULL` | FK `users(id)` ON DELETE SET NULL |
| `actor_role` | `VARCHAR(20) NULL` | Snapshot of actor role |
| `action` | `VARCHAR(80)` | INDEX (e.g. `auth.login.succeeded`, `exam.published`) |
| `target_type` | `VARCHAR(60) NULL` | Logical entity name |
| `target_public_id` | `CHAR(26) NULL` | Target ULID |
| `outcome` | `ENUM('success','failure','denied')` | NOT NULL |
| `reason` | `VARCHAR(500) NULL` | Mandatory for sensitive admin actions |
| `request_id` | `CHAR(36) NULL` | INDEX, correlation UUID |
| `ip_prefix` | `VARCHAR(45) NULL` | Truncated `/24` IPv4 or `/48` IPv6 |
| `user_agent_hash` | `CHAR(64) NULL` | SHA-256 hash |
| `metadata` | `JSON NULL` | Allowlisted non-sensitive fields only |
| `created_at` | `TIMESTAMP` | INDEX, append-only (no `updated_at`) |

### 3. `categories` (Phase 2)
`id`, `public_id (UNIQUE)`, `name (UNIQUE)`, `slug (UNIQUE)`, `description`, `archived_at`, `timestamps`.

### 4. `questions` (Phase 2)
`id`, `public_id (UNIQUE)`, `category_id (FK RESTRICT)`, `question_text (TEXT)`, `option_a..d (VARCHAR 500)`, `correct_answer (ENUM A..D, hidden)`, `explanation (TEXT NULL)`, `difficulty (ENUM easy,medium,hard)`, `status (ENUM draft,active,archived)`, `content_hash (CHAR 64, INDEX)`, `created_by (FK RESTRICT)`, `updated_by (FK NULL)`, `timestamps`.

### 5. `exams` (Phase 2)
`id`, `public_id (UNIQUE)`, `slug (UNIQUE)`, `status (ENUM draft,published,closed,archived)`, `current_version_id (FK exam_versions RESTRICT NULL)`, `available_from (DATETIME NULL)`, `available_until (DATETIME NULL)`, `hard_cutoff (TINYINT DEFAULT 1)`, `max_attempts (TINYINT UNSIGNED DEFAULT 1)`, `closed_at`, `archived_at`, `created_by (FK RESTRICT)`, `timestamps`.

### 6. `exam_versions` (Phase 2)
`id`, `public_id (UNIQUE)`, `exam_id (FK RESTRICT)`, `version_number (INT UNSIGNED)`, `status (ENUM draft,published,superseded)`, `draft_lock_key (GENERATED STORED UNIQUE)`, `title`, `description`, `instructions`, `duration_minutes (SMALLINT UNSIGNED)`, `total_marks (DECIMAL 8,2)`, `pass_marks (DECIMAL 8,2)`, `shuffle_questions`, `shuffle_options`, `negative_marking_enabled`, `score_floor_zero`, `result_release_policy (ENUM immediate,after_exam_closes,manual)`, `show_score_after_submission`, `show_correct_answers`, `published_at`, `published_by (FK RESTRICT NULL)`, `timestamps`. `UNIQUE(exam_id, version_number)`.

### 7. `exam_version_questions` (Phase 2)
`id`, `public_id (UNIQUE)`, `exam_version_id (FK CASCADE)`, `question_id (FK RESTRICT)`, `sort_order (INT UNSIGNED)`, `marks (DECIMAL 8,2)`, `negative_marks (DECIMAL 8,2)`, `question_text_snapshot`, `option_a_snapshot..option_d_snapshot`, `correct_answer_snapshot (hidden)`, `explanation_snapshot`, `category_name_snapshot`, `difficulty_snapshot`, `timestamps`. `UNIQUE(exam_version_id, question_id)`, `UNIQUE(exam_version_id, sort_order)`.

### 8. `exam_attempts` (Phase 2)
`id`, `public_id (UNIQUE)`, `user_id (FK RESTRICT)`, `exam_id (FK RESTRICT)`, `exam_version_id (FK RESTRICT)`, `attempt_number (SMALLINT UNSIGNED)`, `status (ENUM in_progress,submitted,auto_submitted,voided)`, `active_key (VARCHAR 64 NULL UNIQUE)`, `started_at (DATETIME 6)`, `expires_at (DATETIME 6)`, `submitted_at (DATETIME 6 NULL)`, `finalized_at (DATETIME 6 NULL)`, `finalization_reason (ENUM manual,client_timer,deadline_job,reconciliation NULL)`, `void_reason`, `voided_by (FK RESTRICT NULL)`, `voided_at`, `lease_token_hash (CHAR 64 NULL)`, `lease_expires_at (DATETIME 6 NULL)`, `timestamps`. `UNIQUE(user_id, exam_id, attempt_number)`, `INDEX(status, expires_at)`.

### 9. `attempt_questions` (Phase 2)
`id`, `public_id (UNIQUE)`, `attempt_id (FK RESTRICT)`, `exam_version_question_id (FK RESTRICT)`, `position (INT UNSIGNED)`, `option_order (CHAR 4)`, `timestamps`. `UNIQUE(attempt_id, position)`, `UNIQUE(attempt_id, exam_version_question_id)`.

### 10. `attempt_answers` (Phase 2)
`id`, `attempt_question_id (FK RESTRICT UNIQUE)`, `selected_option (ENUM A..D NULL)`, `revision (INT UNSIGNED DEFAULT 0)`, `answered_at (DATETIME 6 NULL)`, `is_correct (TINYINT NULL)`, `marks_awarded (DECIMAL 8,2 NULL)`, `timestamps`.

### 11. `results` (Phase 2)
`id`, `public_id (UNIQUE)`, `attempt_id (FK RESTRICT UNIQUE)`, `user_id (FK RESTRICT)`, `exam_id (FK RESTRICT)`, `exam_version_id (FK RESTRICT)`, `score (DECIMAL 8,2)`, `total_marks (DECIMAL 8,2)`, `percentage (DECIMAL 5,2)`, `passed (TINYINT)`, `correct_count`, `incorrect_count`, `unanswered_count`, `submitted_at (DATETIME 6)`, `visibility (ENUM pending_release,released,withheld)`, `released_at`, `released_by (FK RESTRICT NULL)`, `visibility_reason`, `timestamps`.

### 12. Framework & Operational Tables
- Implemented via migrations: `sessions`, `password_reset_tokens`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`, `personal_access_tokens`, `notifications`.

> **Note:** See the canonical post-Phase-9 dictionary at [DATABASE_DESIGN.md](DATABASE_DESIGN.md).
