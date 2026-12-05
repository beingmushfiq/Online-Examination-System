# Security Engineering & Audit Report

**Target Verification Baseline:** OWASP ASVS (Application Security) & OWASP Top 10 / API Security Top 10  
**Last Audit & Remediation Pass:** 2026-12-06 (Phase 9)

---

## 1. Security Architecture Controls

| Domain | Implemented Enforcement Mechanism | Source Evidence |
| --- | --- | --- |
| **Session & CSRF** | Stateful Sanctum cookies (`HttpOnly`, `SameSite=Lax`, configurable `Secure`), CSRF `/sanctum/csrf-cookie` handshake, `Origin`/`Referer` validation, session regeneration on login/MFA | `config/sanctum.php`, `config/session.php`, `LoginService.php` |
| **Password Policy & Anti-Enumeration** | Bcrypt (`BCRYPT_ROUNDS=12`); `PasswordPolicy` (`min:10`, mixed case + numbers on registration/reset/update); dummy hash check on unknown email; generic `200` on `/auth/forgot-password` | `PasswordPolicy.php`, `LoginService.php`, `AuthController.php` |
| **Brute-Force & Rate Limiting** | Redis-backed limiters (`login` `10/min/email|ip` + progressive `60s/300s/900s` lockout, `register`, `mfa-challenge`, `password-reset`, `sudo`, `answer-save`, `api`) | `AppServiceProvider.php`, `LoginService.php` |
| **Admin TOTP MFA & Sudo Mode** | `RequireMfa` enforces TOTP when `OES_ADMIN_MFA_REQUIRED=true`; single-window TOTP replay block in Redis; 10 single-use recovery codes; 15m `RequireSudo` elevation (`password` + TOTP) on sensitive admin mutations | `RequireMfa.php`, `RequireSudo.php`, `MfaService.php`, `SudoModeService.php` |
| **Authorization & IDOR Prevention** | `EnsureRole`, `EnsureAccountActive`, 6 explicit Laravel Policies + `access-admin-studio` gate verified inside controllers; external ULID `public_id` bindings; strict query scoping on student attempts/results/notifications | `Policies/*`, `EnsureRole.php`, `Student*Controller.php`, `Admin*Controller.php` |
| **Answer-Key & Data Isolation** | Separate `Student/` vs `Admin/` API Resources; `$hidden` model attributes (`id`, `password`, `mfa_secret`, `mfa_recovery_codes`, `active_key`, `lease_token_hash`) | `StudentAttemptResource.php`, `StudentResultResource.php`, `User.php` |
| **Input, CSV & SQL Safety** | Eloquent parameterized queries + `SqlLike::escape()` (`ESCAPE '!'`); strict `FormRequest` allowlists; `CsvSanitizer` neutralizes spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`); `ImportQuestionsCsvRequest` validates `.csv`/`.txt` MIME, `2 MiB` limit, & NUL-bytes | `SqlLike.php`, `CsvSanitizer.php`, `ImportQuestionsCsvRequest.php`, `FilterQueryRequest.php` |
| **Headers, CSP & XSS** | `SecurityHeaders` enforces `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, strict API CSP; ESLint `react/no-danger` (`0` violations); pre-mount theme loader free of inline scripts | `SecurityHeaders.php`, `eslint.config.js` |
| **Audit Logging** | Append-only `AuditLog` rejecting ORM updates/deletes; recursive secret redaction; `/24` IPv4 & `/48` IPv6 truncation; SHA-256 user-agent digests | `AuditLogger.php`, `AuditLog.php` |

---

## 2. Phase 9 Security & Integration Audit Findings (`F-01`–`F-08` — All Closed)

| Finding | Severity | Root Cause | Remediation Enforced & Verified |
| --- | --- | --- | --- |
| **F-01** | **High** | `AdminQuestionController::importCsv` accepted unvalidated `Request` with no file size/MIME limits while frontend posted JSON strings instead of `FormData` | Added `ImportQuestionsCsvRequest` (`file\|mimes:csv,txt\|max:2048`, NUL-byte check) and switched file uploads to `multipart/form-data` (`apiPostForm`) |
| **F-02** | **Medium** | All 7 search endpoints interpolated raw terms directly into `LIKE "%{$search}%"` | Implemented `SqlLike::expression` + `containsPattern` (`ESCAPE '!'`) across all Admin and Student search queries |
| **F-03** | **Medium** | Unvalidated list/export query parameters caused MySQL `1292 Incorrect datetime value` 500s on invalid `date_from` inputs | Created 8 typed `FilterQueryRequest` FormRequests rejecting invalid dates, enums, and pagination bounds with `422` |
| **F-04** | **Medium** | `Idempotency-Key` allowed in CORS without server deduplication; `AbortSignal` and `Blob` CSV error decoding absent in `client.ts` | Built Redis/Cache `EnforceIdempotencyKey` middleware (`X-Idempotent-Replay` + `409 IDEMPOTENCY_CONFLICT`), forwarded `AbortSignal`, and decoded `Blob` JSON errors |
| **F-05** | **Medium** | Admin controllers relied solely on route middleware without in-controller Policy checks | Added `CategoryPolicy`, `QuestionPolicy`, `UserGovernancePolicy`, admin methods on `ExamPolicy`/`ExamAttemptPolicy`/`ResultPolicy`, and `Gate::authorize` calls |
| **F-06** | **Medium** | `AuthController::register` logged in `PendingVerification` accounts right before `EnsureAccountActive` blocked subsequent requests | Guarded `Auth::guard('web')->login($user)` with `$user->status->canAuthenticate()` and handled `verification_required` in `RegisterPage` |
| **F-07** | **Low/Med** | Disconnected `showStudent` & `voidAttempt` endpoints, dead Phase 1 probes (`/admin/status`, `/sudo-check`), redundant `/versions`, and wrong `oes.*` config keys in `AdminOperationsController` | Fixed `oes.*` keys, removed probe & `/versions` routes, added `GET /admin/attempts`, wired Student Profile Drawer & Active Attempts Void flow |
| **F-08** | **Low** | `backend/.env.example` set `SESSION_DOMAIN=localhost` while allowing `127.0.0.1` stateful domains | Set `SESSION_DOMAIN=null` (host-only session cookies compatible across `localhost` and `127.0.0.1`) |

*(See [docs/security/threat-model.md](security/threat-model.md), [docs/security/security-requirements.md](security/security-requirements.md), and [docs/security/hardening-checklist.md](security/hardening-checklist.md) for detailed threat matrices.)*
