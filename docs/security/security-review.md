# Security Review Record

**Status:** Living Document (Updated at each Phase Gate)

| Phase | Date | Scope Reviewed | Checks Executed | Open Critical/High Findings | Reviewer Notes |
|---|---|---|---|---|---|
| Phase 0 | 2026-12-05 | Threat model, ASVS mapping, Auth/MFA/Sudo architecture | Design review | 0 | Baseline established prior to implementation |
| Phase 1 | 2026-12-05 | Auth, Sanctum stateful cookies, Admin TOTP MFA, Sudo 15m TTL, progressive Redis lockout, security headers, append-only audit logs, session ID masking | 36 Pest tests (MySQL `oes_test` + Redis), `composer audit` (0), `npm audit --audit-level=high` (0), OpenAPI lint (0), ESLint `react/no-danger` (0), E2E-001..003 + Guard | 0 | Predis numeric-string lockout bug caught & fixed via real Redis test; session IDs hashed before JSON serialization. Not yet production-ready (Phases 2–7 pending). |
| Phase 2 | 2026-12-05 | Core domain models, immutable exam versions, answer-key isolation, object-level Policies, sudo governance, MySQL FK/unique/row-lock concurrency | 58 Pest tests (376 assertions on MySQL `oes_test` + Redis), Larastan L6 (128/128 files), Redocly OpenAPI lint | 0 | Verified `correct_answer` & `explanation` omitted from student exam, attempt, and unreleased/open-window result responses; verified cross-student IDOR denial (`403`); verified immutable scores & versions. |
| Phase 3 | 2026-12-05 | Admin Studio UI, Sudo modal re-auth + TOTP confirmation, client-side sanitization/escaping, Question bank immutability vs snapshot integrity | 58 Pest tests (380 assertions), 20 Vitest integration/unit tests, 8 Playwright E2E + 9 axe-core WCAG 2.2 AA scans, ESLint `react/no-danger` (0) | 0 | E2E verified Sudo + TOTP enforcement on result release (`403 SUDO_REQUIRED` -> modal -> verified retry) and bank prompt edit isolation against historical submitted result snapshots. Fixed `useSudoAction` pending-action clear timing bug caught by E2E. |
| Phase 4 | 2026-12-05 | Student Portal UI, per-tab lease token handling, answer persistence/reload sync, answer-key withholding, scoped database notifications | 59 Pest tests (395 assertions), Larastan L6 (130/130 files), 23 Vitest integration tests, 9 Playwright E2E + 14 axe-core scans | 0 | Verified cross-student notification scoping, server-side answer-key suppression in UI & API, and reload hydration from authoritative DB state instead of stale browser `history.state`. |
| Phase 5–6 | *Pending* | Exam Engine Hardening, CSV Import/Export, Item Analytics | Pest + Vitest + E2E + CI | *Pending* | — |
| Phase 7 | *Pending* | Full application & deployment hardening | OWASP ZAP + manual checklist | *Pending* | Required before production release |

> Automated scans alone do not constitute full security compliance. Manual authorization and business-logic review is mandatory at every phase gate.
