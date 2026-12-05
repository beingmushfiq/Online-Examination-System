# Testing & Verification Report

**Last Verified:** 2026-12-06  
**Scope:** Backend Pest Suite (MySQL 8.0 `oes_test` + Redis), Larastan Static Analysis, Pint Formatting, Frontend Vitest + MSW, Playwright Chromium E2E + `@axe-core/playwright`, and OpenAPI 3.1 Lint.

---

## 1. Execution Summary Matrix

| Verification Gate | Command Executed | Environment | Result |
| --- | --- | --- | --- |
| **Backend Style** | `.\vendor\bin\pint --test` | PHP 8.4+ | **PASS** |
| **Backend Static Analysis** | `.\vendor\bin\phpstan analyse --memory-limit=512M` | Larastan Level 6 | **PASS (`147/147` files, `0` errors)** |
| **Backend Unit, Feature & Integration** | `php artisan test` | MySQL 8.0 (`oes_test`) + Redis | **PASS (`71` tests passed, `500` assertions, `12.49s`)** |
| **Frontend Lint** | `npm run lint` (`eslint .`) | Node 22 + ESLint 9 (`jsx-a11y`, `react/no-danger`) | **PASS (`0` errors, `0` warnings)** |
| **Frontend Typecheck** | `npm run typecheck` (`tsc -b --noEmit`) | TypeScript 5.9 (`strict`) | **PASS (`0` errors)** |
| **Frontend Unit & Component** | `npm test` (`vitest`) | `jsdom` + React Testing Library + MSW | **PASS (`11` test files, `41` tests passed)** |
| **Frontend Production Build** | `npm run build` | Vite 8.4.1 | **PASS (`1.61s`)** |
| **E2E & WCAG 2.2 AA Scans** | `npx playwright test` | Chromium + Laravel (`oes_e2e`) + `@axe-core/playwright` | **PASS (`11/11` specs, `1.8m`, `0` critical/serious a11y violations)** |
| **OpenAPI 3.1 Lint** | `npx --yes @redocly/cli lint docs/api/openapi.yaml` | Redocly CLI | **PASS (`71ms`, `0` errors)** |
| **Dependency Advisories** | `composer audit --no-interaction`; `npm audit --omit=dev` | Packagist + npm Advisory DB | **PASS (`0` advisories / `0` vulnerabilities)** |

---

## 2. Backend Pest Coverage (`71` Tests / `500` Assertions)

- **Unit Domain Boundaries (`Tests\Unit\*`):**
  - `AccountStatusTest`: State transition matrix across `pending_verification`, `active`, `suspended`, `deactivated`.
  - `AuditLoggerTest`: Recursive secret key redaction (`password`, `mfa_secret`, `token`, etc.) and IPv4 `/24` & IPv6 `/48` anonymization.
  - `DeadlinePolicyTest`: `hard_cutoff` capping, exact `2s` save grace boundary, and manual-before-deadline vs overdue/auto-submit resolution.
  - `ExamAvailabilityAndVisibilityTest`: Publication/window boundaries and score + answer-key visibility rules.
  - `ScoreCalculatorTest`: Boundary inputs (all zero, all correct, all unanswered, negative marking floor, half-up rounding).
- **Authentication, Account & Security (`Tests\Feature\Auth\*`, `Security\*`, `Account\*`):**
  - `RegistrationTest`, `LoginLogoutTest`, `MfaAndSudoTest`, `PasswordResetTest`, `ProfileAndSessionsTest`, `EndpointAuthorizationTest`, `HeadersAndAuthorizationTest`.
  - `SecurityHardeningAndIntegrationTest`: Deprecated Phase 1 probe & `/versions` routes returning `404`; `SqlLike` escaping on `%` and `_`; `422` validation on malformed `date_from`/`status` filters; `ImportQuestionsCsvRequest` rejecting binary NUL-bytes/non-CSV MIME and importing valid multipart `UploadedFile`; `Idempotency-Key` replay (`X-Idempotent-Replay: true`) and payload conflict rejection (`409 IDEMPOTENCY_CONFLICT`); `GET /admin/attempts`, sudo-protected `voidAttempt`, `showStudent`, and unverified registration session suppression.
- **MySQL Integrity, Exam Engine & Admin Operations (`Tests\Feature\Admin\*`, `Student\*`, `Integration\*`):**
  - `MySqlIntegrityAndConcurrencyTest`: FK restriction checks, transaction rollbacks, and 2-connection `SELECT ... FOR UPDATE` race test verifying duplicate concurrent finalization produces 1 result.
  - `ExamLifecycleTest`, `QuestionAndCategoryTest`, `CsvAndAnalyticsTest`, `GovernanceAndResultsTest`, `ExamEngineLifecycleTest`, `ExamResilienceTest`, `StudentNotificationsTest`.

---

## 3. Frontend & Playwright E2E Coverage

- **Vitest (`11` files / `41` tests):** `error.test.ts`, `client.test.ts` (`AbortSignal` cancellation preservation, `Idempotency-Key` header, `Blob` JSON error unwrapping, `FormData` upload), `schemas.test.ts`, `format.test.ts`, `theme.test.tsx`, `ui.test.tsx`, `LoginPage.test.tsx`, `StudentPortal.test.tsx`, `AttemptResilience.test.tsx` (offline queue & double-submit guard), `AdminStudio.test.tsx`, and `AdminAdvanced.test.tsx`.
- **Playwright + `@axe-core/playwright` (`11` specs):**
  - `a11y.spec.ts`: Light & Dark WCAG 2.2 AA scans, zero console errors, zero horizontal overflow on `/`, `/login`, `/register`, plus Landing workspace preview toggle & reduced motion checks.
  - `auth.spec.ts`: Student registration (`E2E-001`), login/reload recovery/logout (`E2E-002`), Admin TOTP MFA login (`E2E-003`), and Student -> Admin authorization guard.
  - `student.spec.ts`: Catalogue, runner answer persistence, reload recovery, manual submit, visibility rules, and `max_attempts` enforcement (`E2E-006..008`, `E2E-010`, `E2E-012..013`).
  - `resilience.spec.ts`: Live timer auto-submission (`E2E-009`), offline answer queue + reconnect flush, and dual-tab `BroadcastChannel` lease takeover lockdown.
  - `admin.spec.ts`: Categories, Questions, 5-Step Builder, student submission isolation vs question prompt mutation (`E2E-014`), `SudoModal` + TOTP result release (`E2E-011`), CSV Dry Run/Import, Exam Analytics, Operations sweeps, Examination Attempts tab, Student Profile Drawer, and Light/Dark Admin WCAG 2.2 AA scans.
