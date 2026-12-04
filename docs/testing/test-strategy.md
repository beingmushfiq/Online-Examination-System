# Testing Strategy

**Status:** Baseline Design (Phase 0)

## Layered Testing Architecture
1. **Backend Unit Tests (Pest):** Pure business rules (`ScoreCalculator`, `DeadlinePolicy`, `ExamAvailability`, state-transition enums, password policy) with explicit mathematical boundary tests.
2. **Backend Feature, Integration & Concurrency Tests (Pest + MySQL `oes_test`):** Full HTTP/Sanctum lifecycle, Policies, Form Requests, FK `RESTRICT` & unique constraints, transaction rollback, and real 2-connection lock contention tests using `DatabaseTruncation`.
3. **Frontend Unit & Component Tests (Vitest + React Testing Library):** Timer math, formatting, Zod schemas, `ApiError` normalization, route guards, UI primitive accessibility, and isolated flows (MSW only where appropriate).
4. **End-to-End & Visual Regression Tests (Playwright + MySQL `oes_e2e`):** Real React SPA communicating with real Laravel API (`E2E-001` through `E2E-017` + network recovery). Desktop & mobile visual baselines in Phase 7.
5. **Accessibility Tests (`@axe-core/playwright` + Manual Keyboard):** WCAG 2.2 AA compliance across all major screens.
6. **Security Testing:** Automated Pest security suite, `composer audit`, `npm audit`, Gitleaks, and authorized OWASP ZAP scan in Phase 7.
7. **Load & Resilience Testing:** `k6` normal/peak/stress scenarios and fault-injection drills in Phases 5 & 7.

## Quality Gates
- Backend line coverage: **>= 80%**
- Critical scoring & finalization branch coverage: **>= 90%**
- Every protected API endpoint has automated authorization tests.
- Every core business rule has boundary tests.
- Zero critical/high unresolved security vulnerabilities before release.
- Zero failing required tests in CI.
