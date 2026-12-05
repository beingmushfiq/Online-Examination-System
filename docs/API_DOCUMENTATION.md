# API Documentation — Online Examination System

**Base URL (Local):** `http://localhost:8000/api/v1`  
**OpenAPI 3.1 Specification:** [docs/api/openapi.yaml](api/openapi.yaml) *(validated via `@redocly/cli lint` with 0 errors)*

---

## 1. Authentication, CSRF & Security Headers

The frontend authenticates via **Laravel Sanctum stateful session cookies** (`HttpOnly`, `SameSite=Lax`, `Secure` in HTTPS production):

1. Before any `POST`, `PUT`, or `DELETE`, request `GET /sanctum/csrf-cookie` with `credentials: 'include'`.
2. Send `Accept: application/json`, `Origin`, `Referer`, and the `X-XSRF-TOKEN` header matching the `XSRF-TOKEN` cookie.
3. No tokens or credentials are stored in browser `localStorage` or `sessionStorage`.
4. All JSON mutations return correlated `X-Request-Id` UUID headers and `meta.server_time` in UTC ISO-8601 (`Z`).

### Standard Envelopes

```json
// Success
{
  "success": true,
  "message": "Operation completed.",
  "data": {},
  "meta": {
    "request_id": "550e8400-e29b-41d4-a716-446655440000",
    "server_time": "2026-12-06T00:00:00.000000Z"
  }
}

// Error
{
  "success": false,
  "message": "Validation failed.",
  "code": "VALIDATION_FAILED",
  "errors": {
    "date_from": ["The date from field must match the format Y-m-d."]
  },
  "meta": {
    "request_id": "550e8400-e29b-41d4-a716-446655440000"
  }
}
```

### Custom Headers & Controls

| Header | Usage | Behavior |
| --- | --- | --- |
| `Idempotency-Key` | Optional (`1–128` safe chars `/^[A-Za-z0-9._:-]{1,128}$/`) on `POST` creation, submit, start, publish/close/reopen/archive, release/withhold, void, admin create, & ops sweeps | Replays identical body with `X-Idempotent-Replay: true` from 24h cache; mismatched payload reuse returns `409 IDEMPOTENCY_CONFLICT`; concurrent execution returns `409 REQUEST_IN_PROGRESS`. |
| `X-Attempt-Lease` | Required on `PUT /student/attempts/{attempt}/lease` & `PUT .../answers/{aq}` | Validated against SHA-256 `lease_token_hash` (`409 LEASE_LOST` on peer tab takeover). |
| `X-Request-Id` | Optional client UUIDv4 | Validated and echoed, or server-generated if absent/malformed. |

---

## 2. Machine Error Codes & Rate Limits

- **HTTP Codes:** `400 BAD_REQUEST`, `401 UNAUTHENTICATED`, `403 FORBIDDEN` / `ACCOUNT_SUSPENDED` / `ACCOUNT_DEACTIVATED` / `ACCOUNT_INACTIVE` / `MFA_ENROLLMENT_REQUIRED` / `SUDO_REQUIRED`, `404 NOT_FOUND`, `409 ANSWER_CONFLICT` / `LEASE_HELD` / `LEASE_LOST` / `ATTEMPT_EXPIRED` / `ATTEMPT_FINALIZED` / `MAX_ATTEMPTS_REACHED` / `INVALID_STATE_TRANSITION` / `IDEMPOTENCY_CONFLICT` / `REQUEST_IN_PROGRESS`, `419 CSRF_MISMATCH`, `422 VALIDATION_FAILED`, `429 RATE_LIMITED` (`Retry-After`), `500 SERVER_ERROR`, `503 SERVICE_UNAVAILABLE`.
- **Rate Limiters (`AppServiceProvider`):** `login` (`10/min/email|ip` + Redis progressive lockout `60s/300s/900s`), `register` (`10/hr/ip`), `mfa-challenge` (`5/15m/session|ip`), `password-reset` (`5/hr/ip`, `3/hr/email`), `sudo` (`10/15m/user`), `answer-save` (`120/min/user|attempt`), `api` (`180/min/user`).

---

## 3. Endpoint Inventory (Verified Against `backend/routes/api.php`)

### 3.1 Health & Authentication (`/api/v1`)
| Method & Path | Middleware | Purpose |
| --- | --- | --- |
| `GET /health/live` | — | Minimal process liveness check |
| `GET /health/ready` | — | Verifies MySQL (`SELECT 1`) and Redis (`PING`) (`503` on failure) |
| `POST /auth/register` | `throttle:register` | Registers active student (or `pending_verification` without session login when `OES_EMAIL_VERIFICATION=true`) |
| `POST /auth/login` | `throttle:login` | Authenticates user or stores 5-min pending MFA challenge |
| `POST /auth/mfa/challenge` | `throttle:mfa-challenge` | Verifies 6-digit TOTP or single-use recovery code |
| `POST /auth/forgot-password` | `throttle:password-reset` | Generic anti-enumeration password reset email dispatch |
| `POST /auth/reset-password` | `throttle:password-reset` | Resets password and deletes existing DB sessions |
| `POST /auth/logout` | `auth:sanctum`, `account.active` | Invalidates web session and regenerates CSRF token |

### 3.2 Authenticated Account & MFA (`/api/v1/me*`)
| Method & Path | Middleware | Purpose |
| --- | --- | --- |
| `GET /me` | `auth:sanctum`, `account.active` | Returns `UserProfileResource` (`sudo_active`, `mfa_enabled`, `display_timezone`) |
| `PUT /me/profile` | `auth:sanctum`, `account.active` | Updates display name |
| `PUT /me/password` | `auth:sanctum`, `account.active` | Updates password (enforcing `PasswordPolicy`) and revokes other sessions |
| `POST /me/confirm-access` | `auth:sanctum`, `throttle:sudo` | Establishes 15-minute sudo timestamp via password (+ TOTP if MFA enabled) |
| `GET /me/sessions` | `auth:sanctum`, `account.active` | Lists active sessions with SHA-256 session handles & masked IP prefixes |
| `DELETE /me/sessions/{sessionHandle}` | `auth:sanctum`, `account.active` | Revokes another session using SHA-256 handle matching |
| `GET /me/mfa`, `POST /me/mfa/enroll`, `POST /me/mfa/confirm` | `auth:sanctum`, `account.active` | Read MFA status, generate TOTP URI/secret, confirm code & issue 10 recovery codes |
| `POST /me/mfa/recovery-codes`, `DELETE /me/mfa` | `auth:sanctum`, `account.active`, `sudo` | Regenerate recovery codes or disable student MFA |

### 3.3 Student Portal (`/api/v1/student/*` — `role:student`)
| Method & Path | Policy / Middleware | Purpose |
| --- | --- | --- |
| `GET /student/dashboard` | `role:student` | Live summary metrics, open/upcoming exams, active attempt & recent results |
| `GET /student/exams` | `FilterStudentExamsRequest` | Search (`SqlLike`), filter `available`/`upcoming`/`ended`, paginate |
| `GET /student/exams/{exam}` | `ExamPolicy::viewAsStudent` | Detailed exam rules without questions or answers |
| `POST /student/exams/{exam}/attempts` | `ExamPolicy::startAttempt`, `idempotent` | Starts or resumes active attempt, returns shuffled questions (keys stripped) + `lease_token` |
| `GET /student/attempts/{attempt}` | `ExamAttemptPolicy::mutateAsStudent` | Hydrates full attempt state + saved answers & revisions |
| `POST /student/attempts/{attempt}/lease` | `ExamAttemptPolicy::mutateAsStudent` | Acquires or takes over active-tab lease (`takeover: boolean`) |
| `PUT /student/attempts/{attempt}/lease` | `ExamAttemptPolicy::mutateAsStudent` | Renews 40s lease TTL via `X-Attempt-Lease` |
| `PUT /student/attempts/{attempt}/answers/{attemptQuestion}` | `ExamAttemptPolicy::mutateAsStudent`, `SaveAnswerRequest`, `throttle:answer-save` | Saves/clears choice (`A`–`D` / `null`) with optimistic `base_revision` & `2s` deadline grace |
| `POST /student/attempts/{attempt}/submit` | `ExamAttemptPolicy::mutateAsStudent`, `idempotent` | Pessimistic-locked idempotent finalization returning visibility-aware `StudentResultResource` |
| `GET /student/results`, `GET /student/results/{result}` | `FilterStudentResultsRequest`, `ResultPolicy::view` | Paginated results history & review (hides score/keys unless policy allows) |
| `GET /student/notifications`, `POST .../read`, `POST .../read-all` | Scoped to `$student->notifications()` | Database notification feed & read-state updates |

### 3.4 Admin Studio (`/api/v1/admin/*` — `role:admin`, `mfa.required`)
| Area | Routes | FormRequest / Sudo / Idempotent Guards |
| --- | --- | --- |
| **Telemetry & Audit** | `GET /admin/dashboard`, `GET /admin/audit-logs` | Gate `access-admin-studio`, `FilterAuditLogsRequest`, `SqlLike` |
| **Categories** | `GET/POST /admin/categories`, `PUT/DELETE /admin/categories/{category}` | `CategoryPolicy`, `StoreCategoryRequest`, `UpdateCategoryRequest`, `idempotent` on create |
| **Question Bank & CSV** | `GET/POST /admin/questions`, `GET /export`, `POST /import`, `GET/PUT/DELETE /{q}`, `POST /{q}/archive`, `POST /{q}/restore` | `QuestionPolicy`, `FilterQuestionsRequest`, `StoreQuestionRequest`, `UpdateQuestionRequest`, `ImportQuestionsCsvRequest` (`file\|csv`), `idempotent` on create & import |
| **Exams & Versions** | `GET/POST /admin/exams`, `GET/PUT /admin/exams/{exam}`, `GET/PUT /{exam}/draft`, `POST /{exam}/{publish\|close\|reopen\|archive}` | `ExamPolicy`, `FilterExamsRequest`, `StoreExamRequest`, `UpdateExamOperationalRequest`, `UpdateExamDraftRequest`, `idempotent` on lifecycle actions |
| **Results, Attempts & Reports** | `GET /admin/results`, `GET /results/export`, `GET /results/{r}`, `POST /results/{r}/{release\|withhold}`, `GET /admin/attempts`, `POST /attempts/{a}/void`, `GET /reports/exams/{exam}` | `ResultPolicy`, `ExamAttemptPolicy`, `FilterResultsRequest`, `FilterAttemptsRequest`, `ActionReasonRequest`, `sudo` + `idempotent` on `release`, `withhold`, `void` |
| **Users Governance** | `GET /admin/students`, `GET /students/{u}`, `POST /students/{u}/{suspend\|reactivate\|deactivate}`, `GET/POST /admin/admins` | `UserGovernancePolicy`, `FilterStudentsRequest`, `ActionReasonRequest`, `CreateAdminRequest`, `sudo` on status transitions & admin creation (`idempotent` on createAdmin) |
| **Operations** | `GET /admin/ops`, `POST /admin/ops/reconcile-overdue`, `POST /admin/ops/release-due-results` | Gate `access-admin-studio`, `sudo` + `idempotent` on sweeps |
