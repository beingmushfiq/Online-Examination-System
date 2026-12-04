# UML-to-Implementation Mapping & Technical Extensions

**Status:** Baseline Design (Phase 0)

The original academic UML specification ([Online_Examination_System_UML_Diagrams.pdf](uml/original/Online_Examination_System_UML_Diagrams.pdf)) defines a conceptual 6-class model. No original domain concept has been removed or silently altered; instead, each conceptual entity is mapped cleanly into a normalized, production-safe relational and service architecture.

## Mapping Summary

| Original UML Element | Implementation Representation | Justification |
|---|---|---|
| `User` (abstract/base) + `Student` & `Admin` inheritance | Single `users` table with `role` (`student` \| `admin`) backed enum + Laravel Policies (`Student` / `Admin` middleware & policies) | Single-table inheritance avoids join overhead while keeping role checks strict and preventing self-assigned roles. Neither actor requires divergent profile columns. |
| `User.userId : int` | Internal `id BIGINT UNSIGNED` + external `public_id CHAR(26)` ULID | Keeps clustered index fast while preventing sequential ID enumeration in URLs and API responses (Extension §5.7). |
| `User.register()`, `login()`, `logout()` | Dedicated Auth Controllers + `LoginService`, `MfaService`, `SudoModeService` | Keeps Eloquent models thin; isolates rate limiting, progressive lockouts, session regeneration, TOTP MFA, and audit logging. |
| `Question.examId : int` (1-to-many composition) | Reusable `questions` bank linked to `exam_versions` via `exam_version_questions` | Allows reusing questions across multiple exams and freezes publish-time question snapshots so editing the bank never corrupts past attempts. |
| `Exam` (`title`, `duration`, `totalMarks`) | Split into `exams` (identity, lifecycle, availability window, attempt limit) + `exam_versions` (immutable published config & metadata) | Enables editing a published exam safely by creating a new draft version without mutating active or historical attempts. |
| `Exam.addQuestion()`, `removeQuestion()`, `getQuestions()` | `ExamDraftService` (draft mutations) + `ExamPublicationService` (validation & snapshotting) | Prevents mutation of published versions; validates `total_marks > 0` and active question status at publication time. |
| *(Implicit in Sequence Diagram steps 10–13)* | Explicit `exam_attempts`, `attempt_questions`, `attempt_answers` tables | Required for server-authoritative `expires_at`, refresh recovery, answer persistence, question/option randomization, multi-tab leases, and auto-submission. |
| `Result.score : int` | `results.score DECIMAL(8,2)` + `total_marks`, `percentage DECIMAL(5,2)`, `passed`, counts, `visibility` | Supports fractional marks and optional negative marking without floating-point rounding drift, while separating immutable score creation from visibility/release. |
| `Result.calculateScore()` & `Question.checkAnswer()` | Pure `ScoreCalculator` invoked exclusively by transactional `AttemptFinalizationService` | Ensures atomic, idempotent, row-locked scoring across manual submission, client expiry, delayed job, and overdue reconciliation. |
| *(Not in original UML)* | `categories`, `audit_logs`, `system_settings`, `question_imports`, `exports`, `notifications`, `scheduler_heartbeats` | Supports normalized question categorization, governance auditing, bulk operations, and operational observability. |
