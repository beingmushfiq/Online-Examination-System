<div align="center">

# Online Examination System

**A Production-Grade, Server-Authoritative MCQ Assessment Platform**

[![CI Quality Gates](https://github.com/beingmushfiq/Online-Examination-System/actions/workflows/ci.yml/badge.svg)](https://github.com/beingmushfiq/Online-Examination-System/actions/workflows/ci.yml)
![PHP 8.3+](https://img.shields.io/badge/PHP-8.3%20%7C%208.4%20%7C%208.5-777BB4?logo=php&logoColor=white)
![Laravel 13](https://img.shields.io/badge/Laravel-13-FF2D20?logo=laravel&logoColor=white)
![React 19.3](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=111)
![TypeScript 5.9](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8.4-646CFF?logo=vite&logoColor=white)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4.3-06B6D4?logo=tailwindcss&logoColor=white)
![MySQL 8.0](https://img.shields.io/badge/MySQL-8.0-4479A1?logo=mysql&logoColor=white)
![Redis 7](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![WCAG 2.2 AA](https://img.shields.io/badge/Accessibility-WCAG%202.2%20AA-0F6B56)

[Features](#key-features) · [Links & Demo Credentials](#links--demo-credentials) · [UI Previews](#screenshots--ui-previews) · [Architecture](#technology-stack--architecture) · [Installation](#installation--local-development) · [Testing](#running-tests) · [Documentation Index](#documentation-index)

</div>

---

## Overview & Purpose

The **Online Examination System** is an academically defensible, full-stack MCQ assessment platform preserving the complete domain model from [Online_Examination_System_UML_Diagrams.pdf](docs/uml/original/Online_Examination_System_UML_Diagrams.pdf) while enforcing production-grade concurrency, security, and accessibility standards.

Unlike basic CRUD quiz prototypes that trust browser timers or leak answer keys in API responses, every timing boundary, snapshot version, grade computation, and access check is governed authoritatively on the server under InnoDB transactional locks.

---

## Key Features

- **Immutable Exam Versioning:** Publishing freezes questions, choices, marks, and keys into immutable `exam_versions` and `exam_version_questions` snapshots, isolating historical transcripts and analytics from future bank edits.
- **Server-Authoritative Timing & Finalization:** UTC deadlines (`expires_at`) capped by optional `hard_cutoff`, strict `2s` save grace window, delayed `FinalizeAttemptAtDeadline` jobs, minute-level `attempts:reconcile-overdue` recovery, and pessimistic `SELECT ... FOR UPDATE` finalization (`ScoreCalculator` + `UNIQUE(attempt_id)`).
- **Resilient Student Exam Runner:** Tab-scoped `sessionStorage` offline queue preserving earliest unsynced `base_revision`, automatic sequential sync on reconnect, `BroadcastChannel` + SHA-256 server lease single-tab enforcement, and double-submit protection.
- **Zero-Exposure Answer Keys & Layered Security:** Separate Student/Admin API Resources, Laravel Policies + middleware (`account.active`, `role`, `mfa.required`, `sudo`, `idempotent`), Sanctum `HttpOnly` cookie sessions + CSRF, progressive Redis login lockouts (strictly enforced in `testing`/`e2e`/`production`, configurable via `OES_LOGIN_RATE_LIMIT_ENABLED` for local dev), Admin TOTP MFA + 15-minute Sudo confirmation, `SqlLike` wildcard escaping (`ESCAPE '!'`), OWASP CSV formula neutralization, and append-only `audit_logs`.
- **Authenticated Profile Photos & Extended Profiles:** Students and administrators can upload, replace, or remove profile photos (`JPG`, `PNG`, `WebP` up to `2 MB`) processed server-side with PHP GD (center-square crop/resize to `512×512`, stripping EXIF metadata) and served privately via `GET /api/v1/users/{user}/avatar` with strict owner/admin authorization, alongside optional academic metadata (`student_id`, `department`, `batch`, `phone`).
- **Admin Studio, Detailed Student Overview & Psychometric Analytics:** Category/Question CRUD, `multipart/form-data` CSV dry-run validation & 500-row atomic import/export, 5-step Exam Builder wizard, dedicated full-page **Student Profile Overview** (`/admin/users/students/:studentId`) with performance KPIs, attempts/results/audit tabs, Sudo session revocation, photo & academic metadata editing, Result Release/Withhold governance, Item Facility & Discrimination (`D`) reports, and Operations console.
- **Responsive Editorial UI (Desktop & Mobile):** Collapsible desktop sidebar (`256px` ↔ `72px` icon rail persisted in `localStorage`), fixed mobile bottom navigation bar with overflow slide drawer, mobile-safe scrollable dialogs, dynamic workspace breadcrumbs, and Light/Dark WCAG 2.2 AA editorial typography (`Newsreader`, `Plus Jakarta Sans`, `JetBrains Mono`).

---

## Links & Demo Credentials

### Application Links

| Resource | URL |
| --- | --- |
| **GitHub Repository** | <https://github.com/beingmushfiq/Online-Examination-System> |
| **Frontend SPA (Public Home)** | <http://localhost:5173> |
| **Sign In Page** | <http://localhost:5173/login> |
| **Student Portal** | <http://localhost:5173/student> |
| **Admin Studio Panel** | <http://localhost:5173/admin> |
| **Backend REST API (Local Dev)** | <http://localhost:8000/api/v1> |
| **API Health Readiness Probe** | <http://localhost:8000/api/v1/health/ready> |
| **OpenAPI 3.1 Specification** | [`docs/api/openapi.yaml`](docs/api/openapi.yaml) |
| **Local Mailpit UI *(Optional SMTP)*** | <http://127.0.0.1:8025> |
| **Live Hosted Demo URL** | `[Live Demo URL — Pending VPS Deployment]` *(see [Deployment Guide](docs/DEPLOYMENT_GUIDE.md))* |

### Local Development Credentials (`php artisan migrate:fresh --seed`)

> [!IMPORTANT]
> The credentials below are provisioned strictly for **local development, E2E, and testing environments** inside [`DatabaseSeeder.php`](backend/database/seeders/DatabaseSeeder.php) (the seeder automatically aborts outside `local`/`e2e`/`testing`). Public HTTP registration (`POST /api/v1/auth/register`) and password updates strictly enforce `PasswordPolicy` (`min:10` characters, uppercase + lowercase + digits).

| Role | Display Name | ID | Email | Password | Environment Note |
| --- | --- | --- | --- | --- | --- |
| **Student** | **Khandaker Mostafizur Rahman** | `2233081416` | `toufiq@gmail.com` | `12345678` | Seeded dev demo student |
| **Student** | **Noorjahan Khatun** | `2233081401` | `noorjahan@gmail.com` | `12345678` | Seeded dev demo student |
| **Student** | **Sumaiya** | `2241081241` | `sumaiya@gmail.com` | `12345678` | Seeded dev demo student |
| **Super Admin** | **Super Admin** | — | `admin@gmail.com` | `12345678` | Seeded dev Super Admin (`OES_ADMIN_MFA_REQUIRED=false` locally) |
| *E2E Student* | *Amina Rahman* | — | `student@oes.local` | `StudentPass123!` | Automated Playwright E2E student fixture |
| *E2E Admin (MFA)* | *Dr. System Administrator* | — | `admin@oes.local` | `AdminPass123!` | Automated Playwright E2E admin fixture (TOTP enrolled under `--env=e2e`) |

---

## Screenshots & UI Previews

### Public Landing & Authentication (Light & Dark Themes)

| Landing Page (Light) | Landing Page (Dark) |
| :---: | :---: |
| ![Landing Light](docs/screenshots/landing-light.png) | ![Landing Dark](docs/screenshots/landing-dark.png) |

| Sign In Screen | Student Portal Dashboard |
| :---: | :---: |
| ![Sign In](docs/screenshots/login-light.png) | ![Student Dashboard](docs/screenshots/student-dashboard-light.png) |

### Student Examination Runner & Transcript Review

| Timed MCQ Examination Runner | Student Transcript & Breakdown |
| :---: | :---: |
| ![Exam Runner](docs/screenshots/student-exam-runner-light.png) | ![Student Result Detail](docs/screenshots/student-result-detail-light.png) |

### Admin Studio Workspaces

| Admin Dashboard & Telemetry | Question Bank & CSV Import |
| :---: | :---: |
| ![Admin Dashboard](docs/screenshots/admin-dashboard-light.png) | ![Question Bank](docs/screenshots/admin-question-bank-light.png) |

| 5-Step Exam Builder | Student Results & Governance |
| :---: | :---: |
| ![Exam Builder](docs/screenshots/admin-exam-builder-light.png) | ![Admin Results](docs/screenshots/admin-results-light.png) |

---

## Technology Stack & Architecture

```mermaid
flowchart LR
  SPA["React 19.3 + TypeScript SPA\n(Vite 8, Tailwind v4, TanStack Query 5)"]
  API["Laravel 13 JSON REST API\n(Sanctum, Policies, Domain Services)"]
  Worker["Supervisor Queue Worker\n+ Minute Scheduler"]
  MySQL[("MySQL 8.0 InnoDB\n17 Physical Tables")]
  Redis[("Redis 7\nRate Limits, Lockouts, Idempotency")]

  SPA -- "Sanctum Cookies + XSRF-TOKEN + Idempotency-Key" --> API
  API --> MySQL
  API --> Redis
  Worker --> MySQL
  Worker --> Redis
```

| Layer | Technologies Used |
| --- | --- |
| **Backend API** | PHP `^8.3` (verified on `8.5` with `ext-gd`, `ext-fileinfo`, `ext-pdo_mysql`, `ext-sodium`), Laravel Framework `^13.0`, Laravel Sanctum `^4.5`, Pragmarx Google2FA `^9.1`, Bacon QR Code `^3.1` |
| **Frontend Core** | React `19.3.1`, TypeScript `5.9.3` (`strict`), Vite `8.4.0`, Tailwind CSS `v4.3.5` (`@tailwindcss/vite`), React Router `^8.5.3` |
| **State, Forms & Data** | TanStack Query `^5.108.4`, Axios `^1.22.0`, React Hook Form `^7.92.0`, `@hookform/resolvers ^7.0.10`, Zod `^4.6.7` |
| **UI, Charts & Motion** | Radix UI Primitives (`dialog`, `dropdown-menu`, `select`, `tabs`, `tooltip`, `checkbox`, `radio-group`, `popover`, `toast`), Lucide React `^1.87.0`, Sonner `^2.0.8`, Recharts `^3.11.3`, Motion `^15.0.1`, GSAP `^3.15.1`, Lenis `^1.3.30`, Self-hosted Fontsource (`Newsreader`, `Plus Jakarta Sans`, `JetBrains Mono`) |
| **Data, Storage & Cache** | MySQL `8.0` InnoDB (`utf8mb4_unicode_ci`, UTC, 17 tables), Redis (`predis/predis ^3.8`), Private Laravel `local` disk for authenticated profile images |
| **Quality & Testing** | Pest PHP `^4.7` (PHPUnit `^12.5`), Larastan `^3.16` (Level 6), Laravel Pint `^1.27`, ESLint `^9.39` (`jsx-a11y`), Oxlint `^1.94`, Prettier `^3.10`, Vitest `^5.1.2` + Testing Library + MSW `^2.15`, Playwright `^1.56` + `@axe-core/playwright ^4.10` + `otpauth ^9.4`, Redocly CLI, Gitleaks |

### Monorepo Layout

```text
online-examination-system/
├── backend/       Laravel 13 API (Controllers, Policies, FormRequests, Domain Services, Migrations, Pest Tests)
├── frontend/      React 19 + Vite SPA (Editorial Design System, Student Portal, Admin Studio, Vitest Suites)
├── database/      ERD sources, schema notes, and CSV fixtures
├── docs/          Full technical & academic suite, UML diagrams, ADRs (0001–0012), OpenAPI 3.1, Screenshots
├── e2e/           Playwright Chromium E2E & WCAG 2.2 AA accessibility suite
├── load/          k6 load test suite
├── deploy/        Ubuntu 24.04 VPS templates (Nginx TLS, PHP-FPM, Supervisor, Cron, Backup/Restore)
└── .github/       5-job CI workflow & manual VPS SSH deployment workflow
```

---

## Key Modules & Workflows

1. **Examination Lifecycle (`ExamDraftService` -> `ExamPublicationService` -> `ExamLifecycleService`):** Single active draft enforced by generated column `draft_lock_key`; publishing freezes `exam_version_questions`; closing/reopening/archiving never alters existing attempts or finalized results.
2. **Attempt Execution & Scoring (`AttemptStartService` -> `AnswerService` -> `AttemptFinalizationService` -> `ScoreCalculator`):** Cryptographic question/option permutation via `random_int()`, 40s tab lease (`X-Attempt-Lease`), optimistic `base_revision` persistence, offline queue auto-flush, row-locked idempotent scoring, and immutable `Result` emission.
3. **Governance, Profiles, MFA & Sudo (`MfaService`, `SudoModeService`, `AccountStatusService`, `UserAvatarService`, `ResultReleaseService`):** 15-minute Sudo re-authentication required before releasing/withholding results, voiding attempts, suspending/deactivating students, revoking student sessions, provisioning admins, or triggering operational sweeps; private GD-normalized profile avatars and full-page Admin Student Profile Overviews (`/admin/users/students/:studentId`).

---

## Installation & Local Development

> Full step-by-step instructions (including Laragon Windows setup & troubleshooting) are available in [`docs/INSTALLATION_GUIDE.md`](docs/INSTALLATION_GUIDE.md).

### 1. Prerequisites
- PHP `8.3+` (`pdo_mysql`, `mbstring`, `intl`, `openssl`, `sodium`, `gd`, `fileinfo`, `zip`, `bcmath`), Composer `2.x`
- Node.js `22+` & npm
- MySQL `8.0+` (`oes_dev`, `oes_test`, `oes_e2e`) and Redis

### 2. Environment Configuration (`.env.example`)
Copy templates before running servers:
- Backend: [`backend/.env.example`](backend/.env.example) -> `backend/.env` (sets `APP_TIMEZONE=UTC`, `SESSION_DRIVER=database`, `SESSION_DOMAIN=null`, `CACHE_STORE=redis`, `OES_DISPLAY_TIMEZONE=Asia/Dhaka`, `OES_LOGIN_RATE_LIMIT_ENABLED=false` for local dev convenience while staying strictly enabled in `testing`/`e2e`/`production`, and `SANCTUM_STATEFUL_DOMAINS=localhost:5173,127.0.0.1:5173,localhost:4173,127.0.0.1:4173`)
- Frontend: [`frontend/.env.example`](frontend/.env.example) -> `frontend/.env` (`VITE_API_URL=http://localhost:8000`)

### 3. Database, Migrations, Seeding & Running Locally

```bash
# 1. Create MySQL schemas: oes_dev, oes_test, oes_e2e
# 2. Configure and start Backend API
cd backend
cp .env.example .env
composer install
php artisan key:generate
php artisan migrate:fresh --seed
php artisan serve --port=8000

# Optional background worker in a second terminal for delayed deadline jobs
php artisan queue:work

# 3. Configure and start Frontend SPA
cd ../frontend
cp .env.example .env
npm ci
npm run dev
```

Visit <http://localhost:5173> and sign in using the seeded demo credentials above.

---

## API Overview & Authentication

- **Base Path:** `/api/v1` (complete catalogue in [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md) and [`docs/api/openapi.yaml`](docs/api/openapi.yaml)).
- **Authentication:** First-party Laravel Sanctum stateful cookie sessions (`GET /sanctum/csrf-cookie` -> `POST /api/v1/auth/login` -> `X-XSRF-TOKEN` on mutating requests).
- **Resilience & Deduplication:** Non-idempotent `POST` routes support the optional `Idempotency-Key` header via [`EnforceIdempotencyKey`](backend/app/Http/Middleware/EnforceIdempotencyKey.php) (`X-Idempotent-Replay: true` / `409 IDEMPOTENCY_CONFLICT`); frontend queries propagate React Query `AbortSignal`s cleanly.

---

## Running Tests

Verified local quality gates (currently **74 Pest tests / 572 assertions** on backend, **13 Vitest suites / 45 tests** on frontend, Larastan Level 6 with **0 errors**, and ESLint + `tsc -b` with **0 errors**; see [`docs/TESTING_REPORT.md`](docs/TESTING_REPORT.md)):

```bash
# Backend formatting, Larastan Level 6, and Pest (MySQL oes_test + Redis)
cd backend
./vendor/bin/pint --test
./vendor/bin/phpstan analyse --memory-limit=512M
php artisan test

# Frontend lint, TypeScript check, Vitest, and Vite build
cd ../frontend
npm run lint
npm run typecheck
npm test -- --run
npm run build

# Playwright Chromium E2E + axe-core WCAG 2.2 AA scans (MySQL oes_e2e)
cd ../e2e
npx playwright test

# OpenAPI 3.1 validation
cd ..
npx --yes @redocly/cli lint docs/api/openapi.yaml
```

---

## Deployment Guide

Production Ubuntu 24.04 LTS templates (Nginx TLS virtual hosts, PHP 8.5-FPM pool, Supervisor queue workers, Cron minute scheduler, consistent MySQL backup/restore verification scripts, and manual SSH deployment workflow) reside under [`deploy/`](deploy/) and `.github/workflows/deploy.yml`. Follow [`docs/DEPLOYMENT_GUIDE.md`](docs/DEPLOYMENT_GUIDE.md) before public cutover.

---

## Documentation Index

Master directory: [**`docs/README.md`**](docs/README.md)

| Technical Documentation | Academic & Specification Package |
| --- | --- |
| [Project Overview](docs/PROJECT_OVERVIEW.md) | [Academic Project Report](docs/ACADEMIC_PROJECT_REPORT.md) |
| [System Architecture](docs/SYSTEM_ARCHITECTURE.md) | [Software Requirements Specification (SRS)](docs/SRS.md) |
| [Database Design](docs/DATABASE_DESIGN.md) | [Viva Preparation Guide](docs/VIVA_PREPARATION.md) |
| [API Documentation](docs/API_DOCUMENTATION.md) · [OpenAPI 3.1](docs/api/openapi.yaml) | [Requirements Traceability](docs/requirements-traceability.md) |
| [Installation Guide](docs/INSTALLATION_GUIDE.md) · [User Manual](docs/USER_MANUAL.md) | [Architecture Decision Records (`ADR-0001`–`ADR-0012`)](docs/architecture/decision-records/README.md) |
| [Testing Report](docs/TESTING_REPORT.md) · [Security Report](docs/SECURITY_REPORT.md) | [UML Specifications & Changes](docs/uml-changes.md) |
| [Deployment Guide](docs/DEPLOYMENT_GUIDE.md) · [Limitations & Future Work](docs/LIMITATIONS_AND_FUTURE_WORK.md) | [Defect Register](docs/defect-register.md) · [Changelog](CHANGELOG.md) |

---

## Contributors & Acknowledgements

**Department of Computer Science & Engineering** — `[University / Institution Name]`  
**Course:** `[Course Code & Title]` · **Supervisor:** `[Supervisor Name & Designation]`

| Name | Student ID | Role |
| --- | --- | --- |
| **Khandaker Mostafizur Rahman** | `2233081416` | Full-Stack Engineering, Backend Domain & Security Architecture |
| **Noorjahan Khatun** | `2233081401` | UML Domain Analysis, Frontend Engineering & Accessibility |
| **Sumaiya** | `2241081241` | Database Design, QA Engineering & Academic Documentation |

---

## License

Developed as a university software engineering project. Backend framework skeleton builds on the MIT License ([`backend/composer.json`](backend/composer.json)). All institutional academic documentation and domain artifacts remain attributed to the project contributors above.
