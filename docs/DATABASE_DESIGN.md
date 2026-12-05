# Database Design & Data Dictionary — Online Examination System

**Engine:** MySQL 8.0 (`InnoDB`, `utf8mb4_unicode_ci`, UTC session `+00:00`)  
**Source of Truth:** Verified directly against the 11 migration files under [`backend/database/migrations/`](../backend/database/migrations/).

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
  users ||--o{ users : "status_changed_by"
  users ||--o{ audit_logs : "actor_id"
  users ||--o{ questions : "created_by / updated_by"
  users ||--o{ exams : "created_by"
  users ||--o{ exam_versions : "published_by"
  users ||--o{ exam_attempts : "takes"
  users ||--o{ exam_attempts : "voided_by"
  users ||--o{ results : "owns"
  users ||--o{ results : "released_by"

  categories ||--o{ questions : "category_id (RESTRICT)"
  exams ||--o{ exam_versions : "exam_id (RESTRICT)"
  exams }o--|| exam_versions : "current_version_id (RESTRICT)"
  exam_versions ||--o{ exam_version_questions : "exam_version_id (CASCADE)"
  questions ||--o{ exam_version_questions : "question_id (RESTRICT)"

  exam_versions ||--o{ exam_attempts : "exam_version_id (RESTRICT)"
  exams ||--o{ exam_attempts : "exam_id (RESTRICT)"
  exam_attempts ||--o{ attempt_questions : "attempt_id (RESTRICT)"
  exam_version_questions ||--o{ attempt_questions : "exam_version_question_id (RESTRICT)"
  attempt_questions ||--o| attempt_answers : "attempt_question_id (RESTRICT, UNIQUE)"
  exam_attempts ||--o| results : "attempt_id (RESTRICT, UNIQUE)"
```

---

## 2. Migration Inventory (12 Migrations / 17 Physical Tables)

| # | Migration File | Tables Created / Altered |
| --- | --- | --- |
| 1 | `0001_01_01_000000_create_users_table.php` | `users`, `password_reset_tokens`, `sessions` |
| 2 | `0001_01_01_000001_create_cache_table.php` | `cache`, `cache_locks` |
| 3 | `0001_01_01_000002_create_jobs_table.php` | `jobs`, `job_batches`, `failed_jobs` |
| 4 | `2026_12_04_194316_create_personal_access_tokens_table.php` | `personal_access_tokens` (Sanctum) |
| 5 | `2026_12_05_000001_extend_users_table_for_oes.php` | Alters `users` with OES RBAC, status & MFA columns |
| 6 | `2026_12_05_000002_create_audit_logs_table.php` | `audit_logs` |
| 7 | `2026_12_05_000003_create_categories_table.php` | `categories` |
| 8 | `2026_12_05_000004_create_questions_table.php` | `questions` |
| 9 | `2026_12_05_000005_create_exams_and_versions_tables.php` | `exams`, `exam_versions`, `exam_version_questions` |
| 10 | `2026_12_05_000006_create_attempts_and_results_tables.php` | `exam_attempts`, `attempt_questions`, `attempt_answers`, `results` |
| 11 | `2026_12_05_000007_create_notifications_table.php` | `notifications` (polymorphic `morphs('notifiable')`) |
| 12 | `2026_12_06_000001_add_student_id_to_users_table.php` | Adds nullable unique `student_id` to `users` |

---

## 3. Core Domain Tables & Constraints

### 3.1 `users` (Extended via `2026_12_05_000001`)
| Column | Type | Constraints / Purpose |
| --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | PK, `AUTO_INCREMENT` |
| `public_id` | `CHAR(26)` | `UNIQUE`, external ULID identifier |
| `student_id` | `VARCHAR(32) NULL` | `UNIQUE`, institutional student roll/ID |
| `name` | `VARCHAR(255)` | User display name (app validates max 120 chars) |
| `email` | `VARCHAR(255)` | `UNIQUE`, normalized lowercase |
| `email_verified_at` | `TIMESTAMP NULL` | Nullable verification timestamp |
| `password` | `VARCHAR(255)` | Bcrypt hash (`BCRYPT_ROUNDS=12`), hidden on serialization |
| `role` | `ENUM('student','admin')` | Default `'student'`, excluded from `$fillable` |
| `status` | `ENUM('pending_verification','active','suspended','deactivated')` | Default `'active'`, excluded from `$fillable` |
| `mfa_secret` | `TEXT NULL` | Laravel `encrypted` cast TOTP secret, hidden |
| `mfa_confirmed_at` | `TIMESTAMP NULL` | Non-null once TOTP enrollment verified |
| `mfa_recovery_codes` | `TEXT NULL` | Laravel `encrypted:array` hashed recovery codes, hidden |
| `status_reason` | `VARCHAR(500) NULL` | Administrative basis for suspend/deactivate |
| `status_changed_at` | `TIMESTAMP NULL` | Timestamp of last status change |
| `status_changed_by` | `BIGINT UNSIGNED NULL` | FK `users(id)` `ON DELETE SET NULL` |
| `last_login_at` | `TIMESTAMP NULL` | Last successful sign-in |
| `remember_token` | `VARCHAR(100) NULL` | Session remember token |
| `created_at` / `updated_at` | `TIMESTAMP` | UTC |
| **Indexes** | `INDEX(role, status)` | Role/standing directory queries |

### 3.2 `audit_logs`
| Column | Type | Constraints / Purpose |
| --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | PK |
| `public_id` | `CHAR(26)` | `UNIQUE` |
| `actor_id` | `BIGINT UNSIGNED NULL` | FK `users(id)` `ON DELETE SET NULL` |
| `actor_role` | `VARCHAR(20) NULL` | Snapshot of role at event time |
| `action` | `VARCHAR(80)` | Indexed dot-delimited `AuditAction` enum |
| `target_type` | `VARCHAR(60) NULL` | Logical model category |
| `target_public_id` | `CHAR(26) NULL` | Target external ULID |
| `outcome` | `ENUM('success','failure','denied')` | Outcome classification |
| `reason` | `VARCHAR(500) NULL` | Governance reason when supplied |
| `request_id` | `CHAR(36) NULL` | Indexed UUID matching `X-Request-Id` |
| `ip_prefix` | `VARCHAR(45) NULL` | Anonymized `/24` IPv4 or `/48` IPv6 prefix |
| `user_agent_hash` | `CHAR(64) NULL` | SHA-256 user-agent digest |
| `metadata` | `JSON NULL` | Secret-redacted metadata payload |
| `created_at` | `TIMESTAMP` | Indexed, ORM-enforced append-only (updates/deletes throw `LogicException`) |

### 3.3 `categories` & `questions`
- **`categories`:** `id`, `public_id (UNIQUE)`, `name (VARCHAR 100 UNIQUE)`, `slug (VARCHAR 120 UNIQUE)`, `description (TEXT NULL)`, `archived_at`, `timestamps`.
- **`questions`:** `id`, `public_id (UNIQUE)`, `category_id (FK categories RESTRICT)`, `question_text (TEXT)`, `option_a..option_d (VARCHAR 500)`, `correct_answer (ENUM 'A','B','C','D')`, `explanation (TEXT NULL)`, `difficulty (ENUM 'easy','medium','hard')`, `status (ENUM 'draft','active','archived')`, `content_hash (CHAR 64 INDEX)`, `created_by (FK users RESTRICT)`, `updated_by (FK users NULL ON DELETE)`, `timestamps`, `INDEX(status, difficulty)`, `INDEX(category_id, status)`.

### 3.4 `exams`, `exam_versions` & `exam_version_questions`
- **`exams`:** `id`, `public_id (UNIQUE)`, `slug (VARCHAR 160 UNIQUE)`, `status (ENUM 'draft','published','closed','archived')`, `current_version_id (FK exam_versions RESTRICT NULL)`, `available_from (DATETIME NULL)`, `available_until (DATETIME NULL)`, `hard_cutoff (BOOLEAN DEFAULT 1)`, `max_attempts (TINYINT UNSIGNED DEFAULT 1)`, `closed_at`, `archived_at`, `created_by (FK users RESTRICT)`, `timestamps`, `INDEX(status, available_from, available_until)`.
- **`exam_versions`:** `id`, `public_id (UNIQUE)`, `exam_id (FK exams RESTRICT)`, `version_number (INT UNSIGNED)`, `status (ENUM 'draft','published','superseded')`, `draft_lock_key (VARCHAR 40 GENERATED ALWAYS AS (IF(status = 'draft', CAST(exam_id AS CHAR(40)), NULL)) STORED UNIQUE)` — **DB-enforced single active draft per exam**, `title`, `description`, `instructions`, `duration_minutes`, `total_marks`, `pass_marks`, `shuffle_questions`, `shuffle_options`, `negative_marking_enabled`, `score_floor_zero`, `result_release_policy (ENUM 'immediate','after_exam_closes','manual')`, `show_score_after_submission`, `show_correct_answers`, `published_at`, `published_by (FK users RESTRICT NULL)`, `UNIQUE(exam_id, version_number)`.
- **`exam_version_questions`:** `id`, `public_id (UNIQUE)`, `exam_version_id (FK CASCADE)`, `question_id (FK questions RESTRICT)`, `sort_order`, `marks`, `negative_marks`, plus immutable publication snapshot fields (`question_text_snapshot`, `option_a_snapshot`..`option_d_snapshot`, `correct_answer_snapshot`, `explanation_snapshot`, `category_name_snapshot`, `difficulty_snapshot`), `UNIQUE(exam_version_id, question_id)`, `UNIQUE(exam_version_id, sort_order)`.

### 3.5 `exam_attempts`, `attempt_questions`, `attempt_answers` & `results`
- **`exam_attempts`:** `id`, `public_id (UNIQUE)`, `user_id (FK RESTRICT)`, `exam_id (FK RESTRICT)`, `exam_version_id (FK RESTRICT)`, `attempt_number (SMALLINT UNSIGNED)`, `status (ENUM 'in_progress','submitted','auto_submitted','voided')`, `active_key (VARCHAR 64 NULL UNIQUE)` — **set to `"{user_id}:{exam_id}"` while `in_progress` and cleared on terminal transition to enforce at most 1 active attempt at DB level**, `started_at (DATETIME 6)`, `expires_at (DATETIME 6)`, `submitted_at (DATETIME 6 NULL)`, `finalized_at (DATETIME 6 NULL)`, `finalization_reason (ENUM 'manual','client_timer','deadline_job','reconciliation' NULL)`, `void_reason (VARCHAR 500 NULL)`, `voided_by (FK users RESTRICT NULL)`, `voided_at (DATETIME 6 NULL)`, `lease_token_hash (CHAR 64 NULL)`, `lease_expires_at (DATETIME 6 NULL)`, `UNIQUE(user_id, exam_id, attempt_number)`, `INDEX(status, expires_at)`.
- **`attempt_questions`:** `id`, `public_id (UNIQUE)`, `attempt_id (FK RESTRICT)`, `exam_version_question_id (FK RESTRICT)`, `position`, `option_order (CHAR 4 DEFAULT 'ABCD')`, `UNIQUE(attempt_id, position)`, `UNIQUE(attempt_id, exam_version_question_id)`.
- **`attempt_answers`:** `id`, `attempt_question_id (FK RESTRICT UNIQUE)`, `selected_option (ENUM 'A','B','C','D' NULL)`, `revision (INT UNSIGNED DEFAULT 0)`, `answered_at (DATETIME 6 NULL)`, `is_correct (BOOLEAN NULL)`, `marks_awarded (DECIMAL 8,2 NULL)`.
- **`results`:** `id`, `public_id (UNIQUE)`, `attempt_id (FK RESTRICT UNIQUE)`, `user_id (FK RESTRICT)`, `exam_id (FK RESTRICT)`, `exam_version_id (FK RESTRICT)`, `score`, `total_marks`, `percentage (DECIMAL 5,2)`, `passed`, `correct_count`, `incorrect_count`, `unanswered_count`, `submitted_at (DATETIME 6)`, `visibility (ENUM 'pending_release','released','withheld')`, `released_at`, `released_by (FK users RESTRICT NULL)`, `visibility_reason`, `INDEX(user_id, submitted_at)`, `INDEX(exam_id, visibility)`. Model hook blocks any mutation of finalized score fields or record deletion (`ImmutableResultException`).

### 3.6 `notifications` & Framework Support Tables
- **`notifications`:** Laravel database notification store (`uuid id PK`, `type`, `morphs('notifiable')`, `data`, `read_at`).
- **Support Tables:** `sessions`, `password_reset_tokens`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`, `personal_access_tokens`.
