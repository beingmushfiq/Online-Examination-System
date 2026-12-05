# API Documentation

**OpenAPI 3.1 Specification:** [docs/api/openapi.yaml](api/openapi.yaml)
**Base URL (Local):** `http://localhost:8000/api/v1`
**Base URL (Production):** `https://api.example.com/api/v1`
**Status:** Phase 1 Auth/Account/Health contracts finalized; Phase 2–6 paths outlined and updated upon implementation.

## Authentication & CSRF

The SPA uses **Laravel Sanctum stateful cookie authentication**:
1. Before the first mutating request (`POST`/`PUT`/`DELETE`), call `GET /sanctum/csrf-cookie`.
2. Send every API request with `credentials: 'include'` (`withCredentials: true` in Axios) and `Accept: application/json`.
3. Axios automatically reads the `XSRF-TOKEN` cookie and attaches the `X-XSRF-TOKEN` header.
4. No bearer token or secret is ever stored in `localStorage` or `sessionStorage`.

## Standard Response Envelope

### Success
```json
{
  "success": true,
  "message": "Operation completed",
  "data": {},
  "meta": {
    "request_id": "550e8400-e29b-41d4-a716-446655440000",
    "server_time": "2026-12-05T01:00:00.000000Z"
  }
}
```

### Error
```json
{
  "success": false,
  "message": "Validation failed.",
  "code": "VALIDATION_FAILED",
  "errors": {
    "email": ["The email field must be a valid email address."]
  },
  "meta": {
    "request_id": "550e8400-e29b-41d4-a716-446655440000"
  }
}
```

## HTTP Status & Machine Error Codes

| HTTP | Code | Meaning |
|---|---|---|
| `400` | `BAD_REQUEST` | Malformed syntax or domain precondition failure |
| `401` | `UNAUTHENTICATED` | Missing or expired session |
| `403` | `FORBIDDEN` | Authenticated user lacks role or resource ownership |
| `403` | `ACCOUNT_SUSPENDED` / `ACCOUNT_DEACTIVATED` | Account status blocks access |
| `403` | `MFA_REQUIRED` / `MFA_ENROLLMENT_REQUIRED` | Admin TOTP challenge or enrollment pending |
| `403` | `SUDO_REQUIRED` | Sensitive action requires password (+ TOTP) confirmation within 15 minutes |
| `404` | `NOT_FOUND` | Resource does not exist or is hidden from actor |
| `409` | `ANSWER_CONFLICT` / `LEASE_HELD` / `LEASE_LOST` / `ATTEMPT_EXPIRED` / `ATTEMPT_FINALIZED` / `MAX_ATTEMPTS_REACHED` / `INVALID_STATE_TRANSITION` / `IDEMPOTENCY_CONFLICT` / `REQUEST_IN_PROGRESS` | Concurrency, idempotency, or lifecycle conflict |
| `419` | `CSRF_MISMATCH` | Expired or missing CSRF token |
| `422` | `VALIDATION_FAILED` | Field validation error (`errors` map populated) |
| `429` | `RATE_LIMITED` | Rate limit or progressive lockout active (`Retry-After` header set) |
| `500` | `SERVER_ERROR` | Unexpected server error (safe generic message in production) |
| `503` | `SERVICE_UNAVAILABLE` | Dependency unavailable or maintenance mode |

## Sudo Mode Header / Session Rule

Sensitive administrative actions (suspending/deactivating students, creating admins, releasing/withholding results, voiding attempts, exporting data, updating system settings) require a valid sudo timestamp in the authenticated session, established via `POST /api/v1/me/confirm-access` (valid for 15 minutes).

## Idempotency & Request Cancellation

- **Idempotency (`Idempotency-Key`):** Non-idempotent `POST` creation and lifecycle endpoints accept `Idempotency-Key` (`1–128` URL-safe characters). Replaying the exact payload returns the cached response with `X-Idempotent-Replay: true`; reusing the key with a modified payload returns `409 IDEMPOTENCY_CONFLICT`.
- **Query Cancellation (`AbortSignal`):** All frontend React Query hooks and CSV blob downloads forward `AbortSignal` to Axios so aborted navigations never surface stale data or false network error banners.
- **CSV Upload & Export Contract:** Question CSV uploads support `multipart/form-data` (`file`, max 2 MiB `.csv`/`.txt`, NUL-byte free) and bounded JSON `{ csv, dry_run }`. Failed CSV blob downloads decode the JSON error envelope cleanly.

## Frontend–Backend Integration Matrix

| Frontend Route / Screen | API Client Wrapper | Backend Route | FormRequest / Policy |
|---|---|---|---|
| `/register`, `/login`, `/mfa-challenge`, `/account/security` | `authApi.*` | `/api/v1/auth/*`, `/api/v1/me*` | `RegisterRequest`, `LoginRequest`, `MfaChallengeRequest`, `ConfirmAccessRequest`, `UpdateProfileRequest`, `UpdatePasswordRequest` |
| `/student`, `/student/exams`, `/student/exams/:examId` | `studentApi.*` | `/api/v1/student/dashboard`, `/exams`, `/exams/{exam}` | `FilterStudentExamsRequest`, `ExamPolicy::viewAsStudent` |
| `/student/attempts/:attemptId` | `studentApi.*` | `/api/v1/student/attempts/*` | `AcquireLeaseRequest`, `SaveAnswerRequest`, `SubmitAttemptRequest`, `ExamAttemptPolicy::mutateAsStudent` |
| `/student/results*`, `/student/notifications` | `studentApi.*` | `/api/v1/student/results*`, `/notifications*` | `FilterStudentResultsRequest`, `ResultPolicy::view` |
| `/admin`, `/admin/audit-logs`, `/admin/ops` | `adminApi.dashboard`, `listAuditLogs`, `getOperations`, `reconcileOverdue`, `releaseDueResults` | `/api/v1/admin/dashboard`, `/audit-logs`, `/ops*` | `FilterAuditLogsRequest`, Gate `access-admin-studio`, `sudo` |
| `/admin/questions` | `adminApi.*Category`, `*Question*` | `/api/v1/admin/categories*`, `/admin/questions*` | `FilterQuestionsRequest`, `StoreQuestionRequest`, `UpdateQuestionRequest`, `ImportQuestionsCsvRequest`, `CategoryPolicy`, `QuestionPolicy` |
| `/admin/exams*` | `adminApi.*Exam*`, `getExamReport` | `/api/v1/admin/exams*`, `/admin/reports/exams/{exam}` | `FilterExamsRequest`, `StoreExamRequest`, `UpdateExamDraftRequest`, `UpdateExamOperationalRequest`, `ExamPolicy::manage*` |
| `/admin/results` | `adminApi.listResults`, `listAttempts`, `releaseResult`, `withholdResult`, `voidAttempt`, `exportResultsCsv` | `/api/v1/admin/results*`, `/admin/attempts`, `/admin/attempts/{attempt}/void` | `FilterResultsRequest`, `FilterAttemptsRequest`, `ActionReasonRequest`, `ResultPolicy`, `ExamAttemptPolicy::void` |
| `/admin/users` | `adminApi.listStudents`, `getStudent`, `suspendStudent`, `reactivateStudent`, `deactivateStudent`, `listAdmins`, `createAdmin` | `/api/v1/admin/students*`, `/admin/admins` | `FilterStudentsRequest`, `ActionReasonRequest`, `CreateAdminRequest`, `UserGovernancePolicy` |
