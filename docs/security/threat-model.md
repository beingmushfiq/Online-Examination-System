# Security Threat Model

**Status:** Baseline Design (Phase 0 — Continuously verified across Phases 1–7)
**Standards Referenced:** OWASP ASVS 5.0.0, OWASP Top 10:2025, OWASP API Security Top 10

## Protected Assets
1. Student identities & email addresses
2. Passwords & authenticated sessions
3. Administrative privileges & TOTP secrets
4. Question-bank content & correct-answer keys
5. Examination attempts, submitted answers & finalized results
6. Historical immutable exam versions
7. Database credentials, application secrets & append-only audit logs

## Threat Analysis Matrix (15 Required Scenarios)

| ID | Asset | Attack Scenario | Likelihood | Impact | Mitigation | Verification Test | Residual Risk |
|---|---|---|---|---|---|---|---|
| **T-01** | Answer Keys | Student inspects API payloads, DOM, or browser storage to obtain `correct_answer` | High | Critical | Separate Student vs Admin API Resources; `$hidden` model attributes; answer keys never sent unless released & window ended | `SEC-01`, `FT-ATT-04` | Low |
| **T-02** | Exam Scores | Student tampers with client JS or sends forged score in submit request | High | Critical | Submit endpoint accepts no score fields; `AttemptFinalizationService` computes marks server-side from version snapshots | `SEC-02`, `FT-ATT-12` | Negligible |
| **T-03** | Exam Timer | Student alters system clock, pauses JS timer, or replays late answer requests | High | High | `expires_at` computed from server UTC clock; answer saves rejected after `expires_at + 2s`; delayed job + minute reconciliation auto-finalize | `SEC-03`, `UT-TIME-01..06`, `E2E-009` | Low (2s network grace) |
| **T-04** | Exam Attempts | Student submits or modifies another student's attempt ID | Medium | Critical | ULID `public_id` + `ExamAttemptPolicy` ownership check inside row-locked service | `SEC-04`, `FT-AUTHZ-04`, `E2E-012` | Negligible |
| **T-05** | Records (IDOR) | Student manipulates query/path parameters to view another student's results or attempts | Medium | High | Ownership-scoped Eloquent queries + Laravel Policies on every student route | `SEC-05`, `FT-AUTHZ-05`, `E2E-012` | Negligible |
| **T-06** | Admin Role | Attacker passes `role=admin` on registration or profile update | High | Critical | `role` and `status` excluded from `$fillable`; public registration hardcodes `UserRole::Student`; admins created via CLI or Sudo Admin UI | `SEC-06`, `FT-AUTH-03` | Negligible |
| **T-07** | Accounts | Attacker brute-forces student or admin credentials | High | High | Redis login throttle (5/min per email+IP) + progressive lockout (`1m -> 5m -> 15m`) + strong password policy | `SEC-07`, `FT-AUTH-08` | Low (distributed botnets) |
| **T-08** | Password Reset | Attacker abuses password recovery for account enumeration or token brute force | Medium | High | Generic `200` response regardless of email existence; 3/hr throttle per email & IP; single-use hashed expiring tokens; revokes all sessions on reset | `SEC-08`, `FT-AUTH-10` | Low |
| **T-09** | Database | Malicious input attempts SQL injection via search, filters, or sorting | Medium | Critical | Parameterized Eloquent/Query Builder queries; strict allowlist validation for sort columns & directions | `SEC-09`, ZAP scan | Negligible |
| **T-10** | Browser / Sessions | Malicious question text or profile name injects XSS payload | Medium | High | Plain-text only; React auto-escaping; ESLint bans `dangerouslySetInnerHTML`; strict CSP (`script-src 'self'`); `HttpOnly` session cookies | `SEC-10`, ZAP scan | Low |
| **T-11** | Authenticated Sessions | External site triggers CSRF against logged-in student or admin | Medium | High | Sanctum CSRF cookie + `X-XSRF-TOKEN` verification + `SameSite=Lax` cookies + strict CORS origin allowlist | `SEC-11`, `FT-SEC-02` | Negligible |
| **T-12** | Import / Export | Attacker uploads oversized/malformed CSV or injects Excel formulas (`=CMD(...)`) into names/questions | Medium | High | MIME/size/UTF-8/header validation; row error report; transactional import; CSV/XLSX export prefixes `=,+,-,@,\t,\r` with `'` | `SEC-CSV-01..02` | Low |
| **T-13** | Admin Integrity | Compromised admin session attempts destructive operations | Low | Critical | Mandatory TOTP MFA in staging/prod; 15-minute Sudo re-auth (password + TOTP) on sensitive actions; `RESTRICT` FKs; append-only `audit_logs` | `SEC-13`, `FT-MFA-01..06` | Low |
| **T-14** | Scoring Integrity | Malicious client fires parallel submit requests to create duplicate results or race scores | Medium | High | `SELECT ... FOR UPDATE` row lock + `UNIQUE(results.attempt_id)` + idempotent return of existing result | `INT-CONC-01`, `E2E-013` | Negligible |
| **T-15** | Availability | Attacker floods login, exam start, or answer-save endpoints to exhaust DB/API | Medium | Medium | Redis-backed per-route rate limits; indexed queries; paginated listings; Nginx request body limits; k6 stress testing | `SEC-15`, k6 stress | Medium (edge DDoS outside VPS) |
