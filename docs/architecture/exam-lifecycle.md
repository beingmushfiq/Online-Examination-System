# Examination Lifecycle & Versioning Specification

**Status:** Baseline Design (Phase 0 — Implemented in Phase 2 & Phase 3)

## 1. Separation of Identity vs. Immutable Versions

- **`exams`** owns identity (`public_id`, `slug`), macro lifecycle (`draft`, `published`, `closed`, `archived`), pointer to `current_version_id`, and operational availability (`available_from`, `available_until`, `hard_cutoff`, `max_attempts`).
- **`exam_versions`** owns everything that governs fairness and grading: `title`, `description`, `instructions`, `duration_minutes`, `total_marks`, `pass_marks`, `shuffle_questions`, `shuffle_options`, `negative_marking_enabled`, `score_floor_zero`, `result_release_policy`, `show_score_after_submission`, `show_correct_answers`.

## 2. Publication Validation Checklist (`ExamPublicationService`)

An exam version can only transition from `draft` → `published` when ALL checks succeed inside a database transaction:
1. Title is non-empty and `duration_minutes` is between `1` and `600`.
2. At least **1** question is attached to the draft version.
3. Every attached source `question` has status `active` (never `draft` or `archived`).
4. Every attached question has `marks >= 0.01`.
5. If `negative_marking_enabled = true`, every attached question satisfies `0 <= negative_marks <= marks`; otherwise `negative_marks` is normalized to `0.00`.
6. Computed `total_marks = SUM(marks) > 0.00`.
7. `0.00 <= pass_marks <= total_marks`.
8. If both `available_from` and `available_until` are set on the parent exam, `available_from < available_until`.

## 3. Publish-Time Snapshotting

Upon passing validation:
1. For each row in `exam_version_questions`, copy the source `question`'s `question_text`, `option_a..d`, `correct_answer`, `explanation`, `category.name`, and `difficulty` into the `*_snapshot` columns.
2. Persist `total_marks`, set `exam_version.status = 'published'`, `published_at = NOW()`, `published_by = actor.id`.
3. If the parent exam previously pointed to an older published version, transition that older version to `superseded` (still immutable, still bound to historical attempts).
4. Set `exam.current_version_id = new_version.id` and `exam.status = 'published'`.
5. Record an `exam.published` entry in `audit_logs`.

## 4. Editing a Published Exam Safely

1. Admin clicks **Edit Exam** on a `published` or `closed` exam.
2. `ExamDraftService` clones the current published version and its question links into a new `exam_versions` row (`version_number = max + 1`, `status = 'draft'`).
3. Students starting the exam during drafting continue using `current_version_id`.
4. Publishing the new draft switches `current_version_id` for **future attempts only**; all in-progress and historical attempts stay bound to their original `exam_version_id`.
