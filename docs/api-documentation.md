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
| `409` | `ANSWER_CONFLICT` / `LEASE_HELD` / `LEASE_LOST` / `ATTEMPT_EXPIRED` / `ATTEMPT_FINALIZED` / `MAX_ATTEMPTS_REACHED` / `INVALID_STATE_TRANSITION` | Concurrency or lifecycle conflict |
| `419` | `CSRF_MISMATCH` | Expired or missing CSRF token |
| `422` | `VALIDATION_FAILED` | Field validation error (`errors` map populated) |
| `429` | `RATE_LIMITED` | Rate limit or progressive lockout active (`Retry-After` header set) |
| `500` | `SERVER_ERROR` | Unexpected server error (safe generic message in production) |
| `503` | `SERVICE_UNAVAILABLE` | Dependency unavailable or maintenance mode |

## Sudo Mode Header / Session Rule

Sensitive administrative actions (suspending/deactivating students, creating admins, releasing/withholding results, voiding attempts, exporting data, updating system settings) require a valid sudo timestamp in the authenticated session, established via `POST /api/v1/me/confirm-access` (valid for 15 minutes).
