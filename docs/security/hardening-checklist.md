# Security & Operational Hardening Checklist (Phase 7)

**Last Updated:** 2026-12-05  
**Scope:** Application Layer (Laravel 13 + React 19), Database/Cache Integrity, Backup & Recovery, Dependency Hygiene

## 1. Authentication, Sessions & Access Control

| Control | Implementation & Verification | Status |
|---|---|---|
| **Stateful Sanctum Cookies & CSRF** | `HttpOnly` + `SameSite=lax` session cookies, CSRF `/sanctum/csrf-cookie` handshake, origin/referer enforcement, plus `$request->hasSession()` guard in `AuthController::register` & `logout` to prevent unhandled `500`s on raw non-SPA clients. | **Verified** |
| **Mandatory Admin MFA + Recovery Codes** | `mfa.required` middleware blocks Admin Studio API routes until TOTP enrolled; TOTP replay window rejected via Redis cache; 10 single-use recovery codes tested via Pest & Playwright (`E2E-003`, `resilience.spec.ts`). | **Verified** |
| **Sudo Mode (`15m` TTL)** | Destructive governance actions (`release`, `withhold`, `void`, `suspend`, `deactivate`, `createAdmin`, `ops/reconcile-overdue`, `ops/release-due-results`, MFA reset) require active `sudo` elevation verified with password + TOTP. | **Verified** |
| **Progressive Lockout & Throttling** | Redis-backed rate limiters: `login` (`10/min` email\|IP + progressive lockout), `register` (`10/hr/IP`), `mfa-challenge` (`5/15min`), `password-reset` (`5/hr/IP`, `3/hr/email`), `sudo` (`10/15min`), `answer-save` (`120/min/user\|attempt`), `api` (`180/min`). | **Verified** |
| **Object-Level Authorization & IDOR Prevention** | Laravel Policies (`CategoryPolicy`, `QuestionPolicy`, `ExamPolicy`, `ExamAttemptPolicy`, `ResultPolicy`, `UserGovernancePolicy`) & `Gate::authorize` enforced across both Student & Admin controllers (`EndpointAuthorizationTest`, `SecurityHardeningAndIntegrationTest`). | **Verified** |
| **HTTP Idempotency & Request Cancellation** | `EnforceIdempotencyKey` middleware deduplicates retried `POST` requests with `Idempotency-Key` via Redis/Cache locks and rejects mismatched payload reuse (`409 IDEMPOTENCY_CONFLICT`); React Query forwards `AbortSignal` to Axios cleanly. | **Verified** |
| **Portable LIKE Escaping & Query Filter Validation** | `SqlLike` escapes `\`, `%`, `_` (`ESCAPE '!'`) across all 7 search endpoints; typed `FilterQueryRequest` FormRequests reject invalid dates, enums, and pagination bounds with `422` cleanly. | **Verified** |
| **Answer Key Isolation** | `correct_answer` & `explanation` omitted from student exam, active attempt, and withheld/open-window result serializers (`StudentResultResource`). | **Verified** |

## 2. Input Validation, Headers & Content Security

| Control | Implementation & Verification | Status |
|---|---|---|
| **Security Headers** | `SecurityHeaders` middleware enforces `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and strict CSP headers without `unsafe-inline` scripts (`applyStoredTheme()` runs from bundled ES module prior to hydration). | **Verified** |
| **XSS / Unsafe DOM Sinks** | ESLint forbids `dangerouslySetInnerHTML` (`react/no-danger`: 0 errors); zero raw HTML rendering in React templates. | **Verified** |
| **CSV Formula Injection Neutralization** | `CsvSanitizer` prefixes leading `=`, `+`, `-`, `@`, `\t`, `\r` payloads with `'` on all question & result CSV exports; import enforces 500-row cap, UTF-8 header validation, and transactional dry-run/commit (`CsvAndAnalyticsTest`). | **Verified** |
| **Append-Only Audit Logging** | `AuditLog` denies updates/deletes; sensitive request keys redacted recursively; IP addresses masked before storage (`AuditLoggerTest`, `HeadersAndAuthorizationTest`). | **Verified** |

## 3. Dependency, Spec & Static Security Audits (2026-12-05)

| Audit Command | Result |
|---|---|
| `composer validate --strict` | `./composer.json is valid` (Exit `0`) |
| `composer audit` | `No security vulnerability advisories found.` |
| `npm audit --audit-level=high` (`frontend/`) | `found 0 vulnerabilities` |
| `npm audit --audit-level=high` (`e2e/`) | `found 0 vulnerabilities` |
| `.\vendor\bin\phpstan analyse --memory-limit=512M` | `133/133` files clean (Larastan Level 6) |
| `npx --yes @redocly/cli lint docs/api/openapi.yaml` | Validated in `63ms`, `0` errors |
| OWASP ZAP Dynamic Scan | *Pending Staging URL*: OWASP ZAP is not installed locally; run ZAP Baseline Scan against the live HTTPS staging deployment in Phase 8 before opening public traffic. |

## 4. Database Backup & Non-Destructive Restore Verification (2026-12-05)

- **Automation Scripts Added:**
  - Windows / Laragon: `deploy/scripts/backup-mysql.ps1` (`--single-transaction --routines --triggers --events --set-gtid-purged=OFF --default-character-set=utf8mb4` + SHA-256 checksum + `-VerifyRestore`).
  - Linux VPS Production: `deploy/scripts/backup-mysql.sh` (compressed `.sql.gz` + `.sha256` + `VERIFY_RESTORE=true` verification against isolated temporary schema).
- **Executed Drill Output (`oes_dev`, 2026-12-05):**
  - Dump written (`42.74 KB`), SHA-256: `cbf223d854192a394de00f5fb88aa327613e5eaeb4cc51c737f106c21509b48c`.
  - Temporary verification schema `oes_dev_restore_verify` created, SQL dump re-imported cleanly (`Exit 0`), row-count parity verified (`users=3`, `exams=1`, `questions=6`, `exam_attempts=0`, `results=0`), and temporary schema dropped cleanly.
