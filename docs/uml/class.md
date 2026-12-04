# Class Diagram

**Source of Truth:** [Online_Examination_System_UML_Diagrams.pdf](original/Online_Examination_System_UML_Diagrams.pdf) (Page 3)
**Status:** Baseline Design (Phase 0)

## 1. Original UML Class Diagram

Faithful Mermaid representation of the original six classes, attributes, operations, and relationships.

```mermaid
classDiagram
  class User {
    -userId : int
    -name : String
    -email : String
    -password : String
    -role : String
    +register()
    +login()
    +logout()
  }

  class Student {
    +viewAvailableExams()
    +takeExam(examId)
    +viewResults()
  }

  class Admin {
    +manageQuestions()
    +createExam()
    +viewStudentResults()
  }

  class Exam {
    -examId : int
    -title : String
    -duration : int
    -totalMarks : int
    +addQuestion()
    +removeQuestion()
    +getQuestions()
  }

  class Question {
    -questionId : int
    -examId : int
    -questionText : String
    -optionA : String
    -optionB : String
    -optionC : String
    -optionD : String
    -correctAnswer : char
    +checkAnswer(ans)
    +update()
  }

  class Result {
    -resultId : int
    -userId : int
    -examId : int
    -score : int
    -submittedAt : DateTime
    +calculateScore()
    +saveResult()
  }

  User <|-- Student
  User <|-- Admin
  Admin "1" --> "0..*" Exam : manages
  Exam "1" *-- "1..*" Question : contains
  Student "1" --> "0..*" Result : receives
  Result "*" --> "1" Exam : is for
```

## 2. Extended Domain Class Diagram (Implementation Model)

Shows how the six UML classes map onto our immutable-versioned, snapshot-safe, service-oriented Laravel domain architecture (explained in [uml-changes.md](../uml-changes.md)).

```mermaid
classDiagram
  class User {
    +id : bigint
    +public_id : ulid
    +name : string
    +email : string
    +role : UserRole
    +status : AccountStatus
    +mfa_confirmed_at : datetime
    +isAdmin() bool
    +isStudent() bool
  }

  class Category {
    +id : bigint
    +public_id : ulid
    +name : string
    +slug : string
  }

  class Question {
    +id : bigint
    +public_id : ulid
    +category_id : bigint
    +question_text : string
    +option_a..d : string
    -correct_answer : char
    +difficulty : Difficulty
    +status : QuestionStatus
    +content_hash : sha256
  }

  class Exam {
    +id : bigint
    +public_id : ulid
    +slug : string
    +status : ExamStatus
    +current_version_id : bigint
    +available_from : datetime
    +available_until : datetime
    +hard_cutoff : bool
    +max_attempts : int
  }

  class ExamVersion {
    +id : bigint
    +public_id : ulid
    +exam_id : bigint
    +version_number : int
    +status : ExamVersionStatus
    +title : string
    +duration_minutes : int
    +total_marks : decimal
    +pass_marks : decimal
    +result_release_policy : enum
  }

  class ExamVersionQuestion {
    +id : bigint
    +exam_version_id : bigint
    +question_id : bigint
    +sort_order : int
    +marks : decimal
    +negative_marks : decimal
    +question_text_snapshot : text
    -correct_answer_snapshot : char
  }

  class ExamAttempt {
    +id : bigint
    +public_id : ulid
    +user_id : bigint
    +exam_version_id : bigint
    +attempt_number : int
    +status : AttemptStatus
    +active_key : string
    +started_at : datetime
    +expires_at : datetime
    +submitted_at : datetime
  }

  class AttemptQuestion {
    +id : bigint
    +attempt_id : bigint
    +exam_version_question_id : bigint
    +position : int
    +option_order : char(4)
  }

  class AttemptAnswer {
    +id : bigint
    +attempt_question_id : bigint
    +selected_option : char
    +revision : int
    +is_correct : bool
    +marks_awarded : decimal
  }

  class Result {
    +id : bigint
    +public_id : ulid
    +attempt_id : bigint
    +score : decimal
    +total_marks : decimal
    +percentage : decimal
    +passed : bool
    +visibility : ResultVisibility
  }

  class AuditLog {
    +id : bigint
    +actor_id : bigint
    +action : AuditAction
    +target_type : string
    +outcome : AuditOutcome
    +request_id : uuid
  }

  Category "1" --> "0..*" Question
  User "1" --> "0..*" Exam : creates
  Exam "1" *-- "1..*" ExamVersion
  ExamVersion "1" *-- "1..*" ExamVersionQuestion
  Question "1" --> "0..*" ExamVersionQuestion : snapshotted_by
  User "1" --> "0..*" ExamAttempt : takes
  ExamVersion "1" --> "0..*" ExamAttempt : governs
  ExamAttempt "1" *-- "1..*" AttemptQuestion
  ExamVersionQuestion "1" --> "0..*" AttemptQuestion
  AttemptQuestion "1" -- "0..1" AttemptAnswer
  ExamAttempt "1" -- "0..1" Result : produces
  User "0..1" --> "0..*" AuditLog : actor
```
