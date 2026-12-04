# Sequence Diagram

**Source of Truth:** [Online_Examination_System_UML_Diagrams.pdf](original/Online_Examination_System_UML_Diagrams.pdf) (Page 4)
**Status:** Baseline Design (Phase 0)

## 1. Original UML Sequence Diagram

Student login, taking an examination, submitting answers, and receiving the automatic result.

```mermaid
sequenceDiagram
  actor Student
  participant UI as Web Interface
  participant Server as PHP Server
  participant DB as MySQL Database

  Student->>UI: 1. Enter email & password
  UI->>Server: 2. Login request
  Server->>DB: 3. Verify user (SELECT)
  DB-->>Server: 4. User record
  Server-->>UI: 5. Login success + exam list

  Student->>UI: 6. Select exam
  UI->>Server: 7. Request exam (examId)
  Server->>DB: 8. Fetch questions
  DB-->>Server: 9. Question list
  Server-->>UI: 10. Exam page, start timer

  loop Until submitted or time up
    Student->>UI: 11. Select answer / next question
  end

  Student->>UI: 12. Submit exam (or timer ends)
  UI->>Server: 13. Send answers
  Server->>DB: 14. Get correct answers
  DB-->>Server: 15. Correct answers
  Server->>Server: 16. calculateScore()
  Server->>DB: 17. Save result (INSERT)
  DB-->>Server: 18. Saved
  Server-->>UI: 19. Result data
  UI-->>Student: 20. Display score
```

## 2. Extended Production Examination Sequence (Server-Authoritative & Idempotent)

Shows Sanctum CSRF/cookie auth, transactional attempt start, incremental answer persistence with lease + revision checks, and row-locked atomic finalization.

```mermaid
sequenceDiagram
  actor Student
  participant SPA as React SPA
  participant API as Laravel 13 API
  participant DB as MySQL 8
  participant Queue as Queue Worker

  Student->>SPA: Click Start Exam
  SPA->>API: POST /api/v1/student/exams/{exam}/attempts
  API->>DB: BEGIN + LOCK user + validate window/attempts
  API->>DB: INSERT exam_attempt (active_key) + attempt_questions + lease
  DB-->>API: COMMIT
  API-->>Queue: Dispatch FinalizeAttemptAtDeadline(delay = expires_at + 3s)
  API-->>SPA: 201 Attempt payload (server_time, expires_at, lease_token, no answer keys)

  loop While in_progress
    Student->>SPA: Select option
    SPA->>API: PUT .../answers/{aq} (X-Attempt-Lease, base_revision)
    API->>DB: Validate lease, deadline (+2s grace), revision
    DB-->>API: Saved (revision + 1)
    API-->>SPA: 200 Synced state
  end

  alt Manual Submit or Client Timer Zero
    SPA->>API: POST /api/v1/student/attempts/{attempt}/submit
  else Browser Closed / Timeout
    Queue->>API: FinalizeAttemptAtDeadline executes AttemptFinalizationService
  end

  API->>DB: BEGIN + SELECT attempt FOR UPDATE
  API->>DB: Read NOW(6), load exam_version_questions (answer keys)
  API->>API: ScoreCalculator::evaluate()
  API->>DB: UPDATE attempt_answers, INSERT results (UNIQUE attempt_id), UPDATE attempt (active_key=NULL)
  DB-->>API: COMMIT
  API-->>SPA: 200 Finalized Result (filtered by visibility policy)
```
