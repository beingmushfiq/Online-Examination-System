# Requirements Traceability Matrix

**Status:** Complete & Verified Across Phases 0–8 (2026-12-05)
**Primary Academic Source:** [Online_Examination_System_UML_Diagrams.pdf](uml/original/Online_Examination_System_UML_Diagrams.pdf)

This matrix explicitly separates:
1. **Original UML Requirements** (directly from pages 2–5 of the UML PDF)
2. **Necessary Technical Enhancements** (required for security, concurrency, data integrity, and operational reliability)
3. **Optional Advanced Features** (agreed value-add capabilities)

---

## 1. Original UML Requirements

| Req ID | UML Element | Requirement Description | Implemented Feature | Frontend Screen | Backend Endpoint | Database Entity | Verification Test IDs | Phase |
|---|---|---|---|---|---|---|---|---|
| **UML-01** | Use Case: Register; Class: `User.register()` | Student registers with name, email, password | Student Registration (forces `student` role) | `/register` | `POST /api/v1/auth/register` | `users` | `FT-AUTH-01..04`, `E2E-001` | Phase 1 |
| **UML-02** | Use Case: Login; Class: `User.login()`, `logout()`; Seq 1–5; Activity | Student and Admin authenticate and log out | Sanctum SPA Login / Logout | `/login`, App Shell | `POST /api/v1/auth/login`, `/logout`, `GET /api/v1/me` | `users`, `sessions` | `FT-AUTH-05..10`, `E2E-002`, `E2E-003` | Phase 1 |
| **UML-03** | Use Case: View Available Exams; Class: `Student.viewAvailableExams()` | Student views exams currently open to take | Student Exam Catalogue | `/student/exams` | `GET /api/v1/student/exams`, `GET /api/v1/student/exams/{exam}` | `exams`, `exam_versions` | `FT-EXM-09`, `E2E-015` | Phase 2 / 4 |
| **UML-04** | Use Case: Take Exam; Class: `Student.takeExam(examId)`; Seq 6–10 | Student starts an exam and timer begins | Transactional Attempt Start & Workspace | `/student/exams/:id`, `/student/attempts/:id` | `POST /api/v1/student/exams/{exam}/attempts`, `GET /api/v1/student/attempts/{attempt}` | `exam_attempts`, `attempt_questions` | `FT-ATT-01..06`, `E2E-006` | Phase 2 / 4 |
| **UML-05** | Use Case: Answer MCQs & Navigate Questions; Seq 11 | Student selects A–D options and navigates freely | Distraction-Free Exam Workspace & Answer Persistence | `/student/attempts/:id` | `PUT /api/v1/student/attempts/{attempt}/answers/{aq}` | `attempt_answers` | `FT-ATT-07..10`, `E2E-006`, `E2E-007` | Phase 2 / 4 |
| **UML-06** | Use Case: Submit Exam; Seq 12–13 | Student manually submits exam | Manual Submission with Confirmation | `/student/attempts/:id` | `POST /api/v1/student/attempts/{attempt}/submit` | `exam_attempts`, `results` | `FT-ATT-11..13`, `E2E-008` | Phase 2 / 4 |
| **UML-07** | Use Case: Auto-Submit on Timer End (`<<extend>>`); Activity | System auto-submits when exam timer expires | Server-Authoritative Timer + Delayed Job + Reconciliation | `/student/attempts/:id` | `POST .../submit` + `FinalizeAttemptAtDeadline` + `attempts:reconcile-overdue` | `exam_attempts`, `jobs`, `results` | `FT-ATT-14..16`, `E2E-009` | Phase 2 / 5 |
| **UML-08** | Use Case: Calculate Result Automatically (`<<include>>`); Class: `Result.calculateScore()`, `saveResult()`, `Question.checkAnswer()` | Server evaluates answers against keys and persists score | `ScoreCalculator` + `AttemptFinalizationService` | `/student/results/:id` | Invoked inside finalization service | `attempt_answers`, `results` | `UT-SCORE-01..15`, `FT-ATT-17` | Phase 2 |
| **UML-09** | Use Case: View Result & Previous Attempts; Class: `Student.viewResults()` | Student views score breakdown and historical attempts | Result Details & Previous Attempts History | `/student/results`, `/student/results/:id` | `GET /api/v1/student/results`, `GET /api/v1/student/results/{result}` | `results`, `exam_attempts` | `FT-RES-01..04`, `E2E-010`, `E2E-012` | Phase 2 / 4 |
| **UML-10** | Use Case: Manage Questions (Add/Edit/Delete); Class: `Admin.manageQuestions()`, `Question.update()` | Admin creates, edits, and archives/deletes MCQ questions | Admin Question Bank | `/admin/questions` | `/api/v1/admin/questions/*` | `questions`, `categories` | `FT-QST-01..07`, `E2E-004` | Phase 2 / 3 |
| **UML-11** | Use Case: Create & Manage Exams; Set Exam Duration & Marks; Class: `Admin.createExam()`, `Exam.addQuestion()`, `removeQuestion()` | Admin creates exams, attaches questions, sets duration and marks | 5-Step Exam Builder & Management | `/admin/exams`, `/admin/exams/:id/builder` | `/api/v1/admin/exams/*`, `/draft`, `/publish`, `/archive` | `exams`, `exam_versions`, `exam_version_questions` | `FT-EXM-01..08`, `E2E-005` | Phase 2 / 3 |
| **UML-12** | Use Case: View Student Results; Class: `Admin.viewStudentResults()` | Admin inspects, searches, and filters student results | Admin Student Results | `/admin/results`, `/admin/results/:id` | `GET /api/v1/admin/results`, `GET /api/v1/admin/results/{result}` | `results`, `users`, `exams` | `FT-RES-05..07`, `E2E-011` | Phase 2 / 3 |

---

## 2. Necessary Technical Enhancements

| Enh ID | Category | Enhancement Description | Rationale | Phase | Test IDs |
|---|---|---|---|---|---|
| **ENH-01** | Data Integrity | Immutable `exam_versions` + publish-time `exam_version_questions` snapshots | Prevents admin edits from altering active attempts or historical results | Phase 2 | `INT-DB-05`, `E2E-014` |
| **ENH-02** | Concurrency | Single `AttemptFinalizationService` with MySQL `FOR UPDATE` row lock & `UNIQUE(attempt_id)` | Prevents duplicate results under concurrent manual/auto submissions | Phase 2 / 5 | `INT-CONC-01..02`, `E2E-013` |
| **ENH-03** | Concurrency | DB-enforced `active_key` unique column on `exam_attempts` | Prevents two concurrent `in_progress` attempts for the same student & exam | Phase 2 | `INT-CONC-03` |
| **ENH-04** | Multi-Tab | Active-tab interaction lease + per-answer `revision` conflict detection (`409`) | Prevents silent overwrites from stale tabs or out-of-order responses | Phase 5 | `FT-ATT-18..20`, `E2E-017` |
| **ENH-05** | Reliability | Offline pending-answer queue & reconnection reconciliation | Protects student work during transient network drops | Phase 5 | `FE-SYNC-01..04`, `E2E-NET-01` |
| **ENH-06** | Security | Strict answer-key isolation (separate Student vs Admin API Resources) | Guarantees `correct_answer` never enters browser payloads or storage | Phase 2 | `SEC-01..03` |
| **ENH-07** | Security | Admin TOTP MFA + recovery codes + 15m Sudo Mode + progressive login lockout | Meets ASVS 5.0.0 administrative & brute-force controls | Phase 1 | `FT-MFA-01..06`, `SEC-07`, `E2E-003` |
| **ENH-08** | Security | ULID `public_id` route keys, CSP/security headers, request correlation IDs | Prevents ID enumeration, XSS, and improves observability | Phase 1 | `FT-SEC-01..05` |
| **ENH-09** | Governance | Account lifecycle (`active`/`suspended`/`deactivated`) + voiding attempts on suspension + append-only `audit_logs` | Enforces administrative accountability and safe account control | Phase 1 / 2 / 3 | `FT-USR-01..05`, `E2E-016` |
| **ENH-10** | Lifecycle | Exam `closed` status, availability window, `hard_cutoff`, `max_attempts`, result visibility (`pending_release`/`released`/`withheld`) | Separates publication from availability and scoring from release | Phase 2 / 3 | `UT-AVAIL-01..08`, `FT-RES-08..10` |
| **ENH-11** | Time | All DB timestamps in UTC (`+00:00`), server clock authoritative, `Asia/Dhaka` display | Eliminates client clock tampering and timezone drift | Phase 1 / 2 / 5 | `UT-TIME-01..06` |

---

## 3. Optional Advanced Features (All Included per Decision D12)

| Adv ID | Feature | Frontend Screen | Backend Endpoint | Phase | Test IDs |
|---|---|---|---|---|---|
| **ADV-01** | Normalized `categories` & `difficulty` enum | `/admin/questions` | `/api/v1/admin/categories/*` | Phase 2 / 3 | `FT-CAT-01..03` |
| **ADV-02** | Question & option randomization (`random_int`) | Exam Builder / Workspace | `AttemptStartService` | Phase 2 / 4 | `UT-SHUF-01..03`, `FT-ATT-05` |
| **ADV-03** | Configurable negative marking & floor-at-zero | Exam Builder / Results | `ScoreCalculator` | Phase 2 / 3 | `UT-SCORE-06..12` |
| **ADV-04** | CSV Question Import (preview/validate/dedupe/queued) & Export (no answer keys) | `/admin/questions` | `/api/v1/admin/questions/import/*`, `/export` | Phase 6 | `FT-IMP-01..06`, `SEC-CSV-01` |
| **ADV-05** | Queued CSV/XLSX Result Export (formula-injection safe, audited) | `/admin/results` | `/api/v1/admin/results/export` | Phase 6 | `FT-EXP-01..04`, `SEC-CSV-02` |
| **ADV-06** | Extended Analytics (difficulty/discrimination index, category breakdown, histogram) | `/admin/reports/:id` | `GET /api/v1/admin/reports/exams/{exam}` | Phase 6 | `UT-ANLYT-01..04`, `FT-RPT-01` |
| **ADV-07** | Active Sessions Management (list & revoke) | `/account/security` | `GET/DELETE /api/v1/me/sessions` | Phase 1 | `FT-AUTH-11..12` |
| **ADV-08** | Admin Operations Dashboard (queue health, failed jobs without payloads, scheduler heartbeat) | `/admin/ops` | `/api/v1/admin/ops/*` | Phase 6 | `FT-OPS-01..03` |
| **ADV-09** | In-App Notifications (`result_released`, etc.) | Header Notification Tray | `/api/v1/notifications/*` | Phase 4 / 6 | `FT-NOTIF-01..02` |
| **ADV-10** | Secondary Dark Theme (light remains default) | Theme Toggle | Client preference (`data-theme`) | Phase 7 | `FE-THEME-01`, `A11Y-DARK-01` |
| **ADV-11** | Operational Settings & Runtime Config Inspection | `/admin/ops`, `/admin/exams` | `GET /api/v1/admin/ops`, `PUT /api/v1/admin/exams/{exam}` | Phase 6 | `CsvAndAnalyticsTest` (`AdminOperationsController`) |
