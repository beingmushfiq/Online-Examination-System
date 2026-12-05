# Project Status Tracker

**Last Updated:** 2026-12-05  
**Current Milestone:** All Phases (0–8) Complete — Production Ready & Academically Documented

Allowed statuses: `Not started` | `In progress` | `Implemented` | `Tested` | `Verified` | `Blocked`

## Feature & Deliverable Matrix

| Phase | Feature / Deliverable | Status | Notes |
|---|---|---|---|
| **Phase 0** | UML Mermaid recreations, Architecture, State Machines, ADRs 0001–0012, Security & Test Baselines | Verified | Complete baseline under `docs/` |
| **Phase 1** | Monorepo, GitHub Repo, Multi-Job CI, Auth/MFA/Sudo, Editorial Design System, E2E-001..003 | Verified | CI green across all jobs |
| **Phase 2** | Full Schema & Models (Categories, Questions, Exams, Immutable Versions, Snapshots, Attempts, Answers, Results) | Verified | 11 migrations on MySQL 8.0 (`oes_dev`, `oes_test`) |
| **Phase 2** | Pure & Transactional Domain Services (`ScoreCalculator`, `DeadlinePolicy`, `ExamAvailability`, `AttemptStartService`, `AnswerService`, `AttemptFinalizationService`, `AccountStatusService`, `ResultReleaseService`) | Verified | 58 Pest tests (376 assertions) pass including MySQL FK/unique/concurrency tests |
| **Phase 2** | Policies, Form Requests, Separate Student/Admin Resources, Core REST Endpoints & OpenAPI 3.1 v0.2.0 | Verified | Redocly lint 0 errors, Larastan L6 128/128 files clean |
| **Phase 3** | Admin Studio UI (Dashboard, Question Bank, 5-Step Builder, Versioning, Results, Students, Admins, Audit) | Verified | Recharts analytics, CRUD, Sudo governance, 20 Vitest + 8 Playwright E2E/axe tests green |
| **Phase 4** | Student Portal UI (Dashboard, Catalogue, Instructions, Active Exam, Results, History, Notifications) | Verified | DB notifications + full Student Portal, 23 Vitest + 59 Pest + 9 Playwright E2E/axe tests green |
| **Phase 5** | Exam Engine Hardening (Resilience Drills, Multi-Tab BroadcastChannel, Offline Pending Queue) | Verified | Offline queue + reconnect flush, BroadcastChannel instant lock, duplicate submit idempotency, overdue reconciliation, E2E-009 auto-submit |
| **Phase 6** | Advanced Features (CSV Import/Export, Results Export, Item Analytics, Ops Dashboard, Settings) | Verified | OWASP CSV sanitization, dry-run import, psychometric report, sudo Ops sweeps; 64 Pest + 29 Vitest + 10 E2E green |
| **Phase 7** | Dark Theme, WCAG 2.2 AA Audit, Load Suite (`k6`), Hardening Checklist, Backup/Restore Drill | Verified | Light/Dark `ThemeToggle` + `--oes-accent-fg`/`--oes-danger-fg`, Light+Dark `axe-core` scans clean, `load/exam-load-test.js` + 8-worker probe (`0` errors), MySQL `backup-mysql` drill PASS, `composer`/`npm`/OpenAPI audits clean (`0` vulns) |
| **Phase 8** | VPS Deployment Blueprint, Academic Report (PDF/DOCX), Viva Prep, Final Sign-Off | Verified | Nginx/PHP-FPM/Supervisor/Cron templates + SSH workflow (`deploy.yml`), updated `defect-register.md` & `requirements-traceability.md`, `viva-preparation.md` (42 Q&A), 7-chapter Academic Report compiled to PDF & DOCX |
