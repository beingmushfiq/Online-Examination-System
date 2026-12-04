# Activity Diagram

**Source of Truth:** [Online_Examination_System_UML_Diagrams.pdf](original/Online_Examination_System_UML_Diagrams.pdf) (Page 5)
**Status:** Baseline Design (Phase 0)

## 1. Original UML Activity Diagram

Flow of activities from login to result display (`Student`) and management tasks (`Admin`).

```mermaid
flowchart TD
  Start(("Start")) --> Open["Open system and enter email & password"]
  Open --> Valid{"Valid credentials?"}
  Valid -- No --> ShowErr["Show error message"] --> Open
  Valid -- Yes --> Role{"User role?"}

  Role -- Student --> ViewExams["View available exams"]
  ViewExams --> SelectExam["Select an exam"]
  SelectExam --> StartExam["Start exam, timer begins"]
  StartExam --> Answer["Answer MCQs / navigate between questions"]
  Answer --> DoneCheck{"Submitted or time up?"}
  DoneCheck -- No --> Answer
  DoneCheck -- Yes --> Submit["Submit exam"]
  Submit --> Calc["Check answers and calculate marks"]
  Calc --> SaveRes["Save result in database"]
  SaveRes --> Display["Display result to student"]
  Display --> End(("End"))

  Role -- Admin --> ManageQ["Add / edit / delete MCQ questions"]
  Role -- Admin --> CreateEx["Create and manage exams, set duration and marks"]
  Role -- Admin --> ViewRes["View student results"]
  Role -- Admin --> ManageInfo["Manage exam information"]
  ManageQ --> End
  CreateEx --> End
  ViewRes --> End
  ManageInfo --> End
```

## 2. Extended Activity Guards (Security & Reliability Additions)

Key checkpoints added without altering the core flows above:
1. **Authentication Gate:** Progressive Redis lockout check → account status check (`active` only) → for Admin, mandatory TOTP MFA challenge / enrollment when `OES_ADMIN_MFA_REQUIRED=true`.
2. **Exam Start Gate:** Verify exam is `published`, within `[available_from, available_until]`, and non-voided attempts `< max_attempts` (or resume existing `in_progress` attempt).
3. **Answer Sync Gate:** Verify active-tab lease token, deadline (`expires_at + 2s` grace), and `base_revision`; queue locally and reconcile on network drop.
4. **Finalization Gate:** Single row-locked transaction shared across manual submit, client timer, delayed job, and minute-level overdue reconciliation.
5. **Sensitive Admin Gate:** Sudo re-authentication (password + TOTP, 15m window) + mandatory reason + append-only audit log for student suspension/deactivation, admin creation, result release/withhold, attempt void, and data export.
