# Project Status Tracker

**Last Updated:** 2026-12-05  
**Current Milestone:** Phase 0 & Phase 1 Complete (Awaiting Phase 1 Review Gate before Phase 2)

Allowed statuses: `Not started` | `In progress` | `Implemented` | `Tested` | `Verified` | `Blocked`

## Feature & Deliverable Matrix

| Phase | Feature / Deliverable | Status | Notes |
|---|---|---|---|
| **Phase 0** | UML Mermaid recreations & extended diagrams (`docs/uml/*`) | Verified | Original PDF preserved in `docs/uml/original/` |
| **Phase 0** | Architecture, State Machines, Lifecycles, Data Integrity, ADRs 0001–0012 | Verified | `docs/architecture/*` |
| **Phase 0** | Database Schema, OpenAPI 3.1 baseline (`docs/api/openapi.yaml`), Traceability | Verified | Redocly lint: 0 errors, 0 warnings |
| **Phase 0** | Threat Model (15 threats), Security Requirements, Test Strategy, Privacy, Ops baselines | Verified | `docs/security/*`, `docs/testing/*`, `docs/operations/*` |
| **Phase 1** | Monorepo, GitHub Repo & Multi-Job CI Pipeline (`.github/workflows/ci.yml`) | Verified | GitHub Actions Run `47417027761` passed across all 5 jobs (`backend` PHP 8.4 & 8.5, `frontend`, `e2e`, `security`) |
| **Phase 1** | Backend Auth, Sanctum SPA, Admin TOTP MFA, Sudo Mode, Sessions, Audit Logs, `oes:admin:create` | Verified | 36 Pest tests (157 assertions), Pint & Larastan L6 pass |
| **Phase 1** | Frontend Editorial Design System, 19 Radix UI Primitives, Auth/MFA/Security UI & Shells | Verified | ESLint, TS strict, 16 Vitest tests, Vite build pass; Student/Admin dashboard data awaits Phase 2–4 (marked partial) |
| **Phase 1** | Playwright E2E-001, E2E-002, E2E-003, Role Guard & `axe-core` WCAG 2.2 AA Baseline | Verified | 7/7 Playwright tests pass against live Laravel (`oes_e2e`) |
| **Phase 2** | Full Schema, Models, Scoring & Exam Engine Services, Core REST API | Not started | Next phase upon approval |
| **Phase 3** | Admin Studio (Dashboard, Questions, 5-Step Builder, Results, Users, Audit) | Not started | — |
| **Phase 4** | Student Portal (Dashboard, Catalogue, Active Exam, Results, History) | Not started | — |
| **Phase 5** | Exam Engine Hardening (Jobs, Lease+Revision, Offline Recovery, Resilience) | Not started | — |
| **Phase 6** | Advanced Features (CSV Import/Export, Analytics, Ops Dashboard, Settings) | Not started | — |
| **Phase 7** | Dark Theme, WCAG 2.2 AA Audit, Visual Regression, k6, ZAP, Backup Drill | Not started | — |
| **Phase 8** | VPS Deployment, Academic Report (DOCX/PDF), Viva Prep | Not started | — |
