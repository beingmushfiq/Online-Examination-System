# Explicit State Management

**Status:** Baseline Design (Phase 0 — Enforced in backend services & frontend state machines)

Application state is modeled as explicit finite state machines with backed PHP enums, service-enforced transition tables, and audit logging. Controllers must never assign lifecycle status columns directly.

---

## 1. User Account Lifecycle (`AccountStatus`)

```mermaid
stateDiagram-v2
  [*] --> active : Public Register (OES_EMAIL_VERIFICATION=false)
  [*] --> pending_verification : Public Register (OES_EMAIL_VERIFICATION=true)
  pending_verification --> active : Verify Email
  active --> suspended : Admin Suspend (Sudo + Reason)
  suspended --> active : Admin Reactivate (Sudo + Reason)
  active --> deactivated : Admin Deactivate (Sudo + Reason)
  suspended --> deactivated : Admin Deactivate (Sudo + Reason)
  deactivated --> [*]
```

| Transition | Authorized Actor | Side Effects |
|---|---|---|
| `register` → `active` | Guest (public) | Forces `role = student`; logs `auth.registered`. |
| `active` → `suspended` | Admin (Sudo) | Revokes all active sessions; **voids all `in_progress` attempts** (`void_reason = account_suspended`); records `audit_logs` with mandatory reason. |
| `suspended` → `active` | Admin (Sudo) | Restores authentication eligibility; audited with reason. |
| `active \| suspended` → `deactivated` | Admin (Sudo) | Revokes all active sessions; voids any `in_progress` attempts; permanently blocks login; preserves historical results; audited. |

---

## 2. Examination Lifecycle (`ExamStatus`) & Version Lifecycle (`ExamVersionStatus`)

```mermaid
stateDiagram-v2
  [*] --> draft : Admin creates exam (v1 draft)
  draft --> published : ExamPublicationService::publish()
  published --> published : Publish new version (old -> superseded)
  published --> closed : Admin closes exam (blocks new starts)
  closed --> published : Admin reopens exam (audited)
  published --> archived : Admin archives exam
  closed --> archived : Admin archives exam
  archived --> [*]
```

- **Publication vs. Availability (`ExamAvailability`):** A `published` exam resolves to one of: `scheduled` (`now < available_from`), `available` (`available_from <= now < available_until`), or `window_ended` (`now >= available_until`).
- **Immutability Rule:** Once an `exam_version` reaches `published` or `superseded`, any model update or delete throws `ImmutableVersionException`. Editing a published exam creates or updates a single `draft` version (enforced by generated unique column `draft_lock_key`).

---

## 3. Question Lifecycle (`QuestionStatus`)

```mermaid
stateDiagram-v2
  [*] --> draft
  [*] --> active
  draft --> active : Admin activates
  active --> archived : Admin archives
  archived --> active : Admin restores
```

- Only `active` questions may be added to a draft exam version.
- Hard delete is permitted **only** if the question has zero references in `exam_version_questions`; otherwise the API enforces archival.

---

## 4. Examination Attempt Lifecycle (`AttemptStatus`)

```mermaid
stateDiagram-v2
  [*] --> in_progress : AttemptStartService::startOrResume()
  in_progress --> submitted : AttemptFinalizationService (manual, now < expires_at)
  in_progress --> auto_submitted : AttemptFinalizationService (timer / job / reconciliation / late submit)
  in_progress --> voided : AttemptLifecycleService::void() (Admin Sudo OR Account Suspension)
  submitted --> [*]
  auto_submitted --> [*]
  voided --> [*]
```

- **Terminal states:** `submitted`, `auto_submitted`, `voided`.
- Terminal attempts clear `active_key = NULL`, reject all answer mutations (`409 ATTEMPT_FINALIZED`), and cannot be restarted.
- `submitted` and `auto_submitted` produce **exactly one** `results` row (`UNIQUE(attempt_id)`). `voided` produces **no** result and does not consume `max_attempts`.

---

## 5. Answer Persistence & Frontend Synchronization State

- **Backend state:** `no row` or `attempt_answers` row (`selected_option: 'A'|'B'|'C'|'D'|null`, monotonically increasing `revision`).
- **Frontend state machine (per question):**

```mermaid
stateDiagram-v2
  [*] --> unanswered
  unanswered --> saving : Student selects option
  saving --> saved : 200 OK (revision confirmed)
  saving --> unsynced : Network error / timeout
  unsynced --> saving : Auto-retry / Reconnect
  unsynced --> sync_failed : Retries exhausted or 409 conflict
  saved --> saving : Student changes selection
  sync_failed --> saved : Reconciled with server state
  unanswered --> locked : Attempt finalized or lease lost
  saving --> locked : Attempt finalized or lease lost
  saved --> locked : Attempt finalized or lease lost
  unsynced --> locked : Attempt finalized or lease lost
```

---

## 6. Result Visibility Lifecycle (`ResultVisibility`)

```mermaid
stateDiagram-v2
  [*] --> released : Finalized with policy=immediate
  [*] --> pending_release : Finalized with policy=after_exam_closes or manual
  pending_release --> released : ReleaseDueResults job OR Admin Release (Sudo)
  released --> withheld : Admin Withhold (Sudo + Reason)
  withheld --> released : Admin Release (Sudo + Reason)
```

Score, total marks, percentage, and answer evaluations are **immutable** once written by `AttemptFinalizationService`. Visibility changes never alter scores.

---

## 7. Background Job & Async Operation Lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending : Dispatched afterCommit()
  pending --> processing : Queue worker picks up
  processing --> succeeded : Completed cleanly
  processing --> retrying : Transient failure (backoff)
  retrying --> processing : Next attempt
  processing --> failed : Max tries exceeded -> failed_jobs
```

Tracked explicitly on `question_imports`, `exports`, and Laravel's `failed_jobs` table, surfaced safely on the Admin Operations dashboard without exposing sensitive payloads.
