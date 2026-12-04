# Use Case Diagram

**Source of Truth:** [Online_Examination_System_UML_Diagrams.pdf](original/Online_Examination_System_UML_Diagrams.pdf) (Page 2)
**Status:** Baseline Design (Phase 0)

## 1. Original UML Use Case Diagram

Preserves the exact actors (`Student`, `Admin`) and use cases from the original academic UML specification.

```mermaid
flowchart LR
  Student(["Student"])
  Admin(["Admin"])

  subgraph OES["Online Examination System (Original UML)"]
    UC_Reg["Register"]
    UC_Login["Login"]
    UC_ViewExams["View Available Exams"]
    UC_TakeExam["Take Exam"]
    UC_Answer["Answer MCQs & Navigate Questions"]
    UC_AutoSubmit["Auto-Submit on Timer End"]
    UC_Submit["Submit Exam"]
    UC_Calc["Calculate Result Automatically"]
    UC_ViewRes["View Result & Previous Attempts"]
    UC_ManageQ["Manage Questions (Add / Edit / Delete)"]
    UC_CreateExam["Create & Manage Exams"]
    UC_DurationMarks["Set Exam Duration & Marks"]
    UC_StudentRes["View Student Results"]
  end

  Student --- UC_Reg
  Student --- UC_Login
  Student --- UC_ViewExams
  Student --- UC_TakeExam
  Student --- UC_ViewRes

  UC_TakeExam -. "<<include>>" .-> UC_Answer
  UC_TakeExam -. "<<include>>" .-> UC_Submit
  UC_AutoSubmit -. "<<extend>>" .-> UC_Submit
  UC_Submit -. "<<include>>" .-> UC_Calc

  Admin --- UC_Login
  Admin --- UC_ManageQ
  Admin --- UC_CreateExam
  Admin --- UC_DurationMarks
  Admin --- UC_StudentRes
```

## 2. Extended Production Use Cases

Additional capabilities layered cleanly atop the UML core (clearly classified in [requirements-traceability.md](../requirements-traceability.md)):

```mermaid
flowchart LR
  Student(["Student"])
  Admin(["Admin"])
  Scheduler(["System Scheduler / Queue"])

  subgraph Ext["Technical & Advanced Extensions"]
    E_Sessions["Manage Active Sessions & Password"]
    E_Resume["Resume Attempt & Recover After Refresh/Disconnect"]
    E_Lease["Single Active Tab Lease & Conflict Resolution"]
    E_MFA["Enroll & Authenticate with TOTP MFA + Sudo Mode"]
    E_Version["Version & Publish / Close / Archive Exams"]
    E_Accounts["Manage Student Status (Suspend / Reactivate / Deactivate)"]
    E_Release["Withhold / Release Results & Void Attempts"]
    E_ImportExport["Bulk CSV Question Import/Export & Results Export"]
    E_AuditOps["Inspect Audit Logs, Analytics & Queue/Scheduler Ops"]
    E_AutoFinalize["Auto-Finalize Overdue Attempts & Release Due Results"]
  end

  Student --- E_Sessions
  Student --- E_Resume
  Student --- E_Lease

  Admin --- E_MFA
  Admin --- E_Version
  Admin --- E_Accounts
  Admin --- E_Release
  Admin --- E_ImportExport
  Admin --- E_AuditOps

  Scheduler --- E_AutoFinalize
```
