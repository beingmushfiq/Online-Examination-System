# Security Requirements & OWASP Verification Mapping

**Status:** Baseline Design (Phase 0)
**Standards:** OWASP ASVS 5.0.0, OWASP Top 10:2025, OWASP API Security Top 10

| Control Area | Requirement | OWASP Reference | Implementation Mechanism | Phase |
|---|---|---|---|---|
| **Authentication** | Password min 10 chars, mixed case, numeric, breach check (staging/prod), hashed via bcrypt/argon2id | ASVS V2, Top10 A07 | Laravel `Password` rule + `Hash::make` | Phase 1 |
| **Brute-Force Defense** | Rate limits + progressive lockout (`1m -> 5m -> 15m`) | ASVS V2.2, API4 | Redis `RateLimiter` + `LoginService` | Phase 1 |
| **Admin MFA** | TOTP MFA + 10 single-use hashed recovery codes mandatory in staging/prod | ASVS V2.8 | `MfaService` (`pragmarx/google2fa`) + `RequireMfa` | Phase 1 |
| **Re-Authentication** | 15-minute Sudo Mode (password + TOTP) for high-impact admin actions | ASVS V2.1, V4 | `SudoModeService` + `RequireSudo` | Phase 1 |
| **Session Management** | `HttpOnly`, `SameSite=Lax`, `Secure` (HTTPS), regenerate on login/MFA, invalidate on logout/suspension | ASVS V3 | Sanctum stateful SPA + DB sessions | Phase 1 |
| **Access Control** | Object-level Laravel Policies + role middleware on every protected route; never trust client IDs/roles | ASVS V4, API1, API5 | `Policies/*`, `EnsureRole`, ownership-scoped queries | Phase 1–2 |
| **Validation & Injection** | Dedicated Form Requests, strict allowlists, parameterized queries, no `dangerouslySetInnerHTML`, CSV formula escaping | ASVS V5, Top10 A03 | `Http/Requests/*`, Eloquent, ESLint `react/no-danger` | Phase 1–6 |
| **Sensitive Data** | ULID `public_id`; never expose answer keys, password hashes, tokens, or stack traces; redact logs | ASVS V6/V7/V8, API3 | Separate Student/Admin Resources, `AuditLogger` redaction | Phase 1–2 |
| **HTTP Security Headers** | CSP, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `frame-ancestors 'none'`, HSTS (prod), strict CORS | ASVS V14 | `SecurityHeaders` middleware + Nginx | Phase 1 / 7 |
| **Audit & Logging** | Append-only `audit_logs` + structured JSON logs with `request_id` correlation, zero secrets | ASVS V7 | `AuditLogger` + `AssignRequestId` | Phase 1 |
