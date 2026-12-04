# Master Test Cases Catalogue

**Status:** Baseline Catalogue (Phase 0 — Marked Pass/Fail in `test-results.md` only after actual execution)

## Phase 1 Test Cases (Auth, MFA, Sudo, Security & Foundation)
- `FT-AUTH-01`: Valid student registration creates `role=student`, `status=active`, hashes password, authenticates session.
- `FT-AUTH-02`: Duplicate email registration returns `422 VALIDATION_FAILED`.
- `FT-AUTH-03`: Mass-assignment attempt (`role=admin`, `status=suspended`) on registration is ignored.
- `FT-AUTH-04`: Weak password rejected (`<10` chars or missing case/number).
- `FT-AUTH-05`: Valid login succeeds, regenerates session ID, updates `last_login_at`, logs audit entry.
- `FT-AUTH-06`: Invalid credentials return generic `401` without user enumeration.
- `FT-AUTH-07`: Suspended (`403 ACCOUNT_SUSPENDED`) and deactivated (`403 ACCOUNT_DEACTIVATED`) accounts blocked on login and active session middleware.
- `FT-AUTH-08`: Repeated failed logins trigger Redis progressive lockout (`429 RATE_LIMITED`).
- `FT-AUTH-09`: Logout invalidates session; subsequent `/me` returns `401`.
- `FT-AUTH-10`: Forgot/reset password returns generic `200`, resets hash via token, revokes existing sessions.
- `FT-AUTH-11..12`: Active sessions list returns user's sessions only; revoking another user's session returns `404`.
- `FT-MFA-01..06`: Enroll generates QR SVG + secret; confirm requires valid TOTP and issues 10 single-use recovery codes; TOTP login challenge promotes session and blocks TOTP replay; recovery code works once; admin with `OES_ADMIN_MFA_REQUIRED=true` cannot access admin API until enrolled.
- `FT-SUDO-01..03`: Confirm-access grants 15m sudo window; requires TOTP when MFA enabled; expired sudo rejected with `403 SUDO_REQUIRED`.
- `FT-SEC-01..05`: Envelope format + `X-Request-Id`, security headers (`CSP`, `nosniff`, `Referrer-Policy`), guest `401`, student `403` on admin route, audit log redacts secrets.

## Required End-to-End Workflows (Playwright)
- `E2E-001` Registration *(Phase 1)*
- `E2E-002` Student authentication & dashboard *(Phase 1)*
- `E2E-003` Admin authentication with TOTP MFA & Admin Studio *(Phase 1)*
- `E2E-004` Question management *(Phase 3)*
- `E2E-005` Examination creation & publication *(Phase 3)*
- `E2E-006` Examination attempt & navigation *(Phase 4)*
- `E2E-007` Answer recovery after browser refresh *(Phase 4)*
- `E2E-008` Manual submission & valid result *(Phase 4)*
- `E2E-009` Automatic submission on timer expiry *(Phase 5)*
- `E2E-010` Result history *(Phase 4)*
- `E2E-011` Admin result search & filtering *(Phase 3)*
- `E2E-012` Cross-student & role authorization *(Phase 4)*
- `E2E-013` Concurrent submission produces one result *(Phase 5)*
- `E2E-014` Historical consistency after question edits *(Phase 3)*
- `E2E-015` Unavailable / archived / unpublished exam rejected *(Phase 4)*
- `E2E-016` Suspended account blocked *(Phase 4)*
- `E2E-017` Multiple tabs lease takeover & conflict resolution *(Phase 5)*
- `E2E-NET-01` Network interruption & answer reconciliation *(Phase 5)*
