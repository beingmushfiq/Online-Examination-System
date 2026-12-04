# Test Plan

**Status:** Baseline Design (Phase 0)

| Layer | Tooling | Environment / DB | Execution Cadence |
|---|---|---|---|
| Backend Unit & Feature | Pest 3/4 + Laravel | MySQL `oes_test` + Redis | Every PR & local commit |
| Backend Concurrency | Pest (`DatabaseTruncation`, 2 connections) | MySQL `oes_test` | Every PR (Phase 2+) |
| Backend Static Analysis | Pint + Larastan (L6 → L8) | PHP 8.4 & 8.5 | Every PR |
| Frontend Unit / RTL | Vitest + Testing Library + jsdom | Node | Every PR |
| Frontend Static | ESLint + TypeScript `tsc --noEmit` | Node | Every PR |
| E2E & Accessibility | Playwright + `@axe-core/playwright` | MySQL `oes_e2e` + Redis | Every PR |
| Dependency & Secret Audit | `composer audit`, `npm audit`, Gitleaks | CI | Every PR |
| Performance & DAST | `k6`, OWASP ZAP | Isolated local/staging | Phase 7 & pre-release |
