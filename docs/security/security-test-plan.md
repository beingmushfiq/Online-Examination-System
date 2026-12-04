# Security Test Plan

**Status:** Baseline Design (Phase 0 — Executed incrementally Phases 1–7)

## Automated Security Verification (CI + Pest)
1. **Access Control (BOLA/BFLA):** Every protected endpoint has Pest tests asserting guest (`401`), wrong role (`403`), cross-student ownership denial (`403`/`404`), and suspended/deactivated rejection (`403`).
2. **Mass Assignment:** Tests send forbidden fields (`role`, `status`, `score`, `is_correct`, `user_id`) and verify they are ignored or rejected.
3. **Answer-Key Leakage:** Assertions inspect raw JSON payloads across student exam detail, attempt start, attempt fetch, answer save, and unreleased result responses to verify `correct_answer` and `explanation` never appear.
4. **Session & CSRF:** Tests verify session ID changes on login & MFA challenge, logout invalidates session, CSRF mismatch returns `419`, and CORS rejects untrusted origins.
5. **Rate Limiting & Lockout:** Tests trigger login failure thresholds and assert `429 RATE_LIMITED` with `Retry-After`.
6. **CSV Formula Injection:** Phase 6 tests verify cells starting with `=`, `+`, `-`, `@`, `\t`, `\r` are safely escaped on export.
7. **Supply Chain & Secret Scanning:** CI runs `composer audit`, `npm audit --audit-level=high`, and Gitleaks on every PR.

## Dynamic Application Security Testing (Phase 7)
- Authorized OWASP ZAP baseline and authenticated API scan against a local isolated instance (`oes_e2e`).
- Findings triaged into [defect-register.md](../defect-register.md); zero unresolved critical or high findings permitted before production release.
