# Online Examination System

A production-grade, academically defensible MCQ Online Examination System built as a full-stack monorepo (**Laravel 13 REST API** + **React / TypeScript SPA** + **MySQL 8** + **Redis**), preserving the core domain model from [Online_Examination_System_UML_Diagrams.pdf](docs/uml/original/Online_Examination_System_UML_Diagrams.pdf) while implementing enterprise-grade security, immutable exam versioning, server-authoritative timing, explicit state management, and layered automated testing.

## Monorepo Layout

```text
online-examination-system/
├── backend/       Laravel 13 JSON REST API (Sanctum SPA auth, TOTP MFA, MySQL, Redis)
├── frontend/      React + Vite + TypeScript SPA (Tailwind v4, TanStack Query, Radix UI)
├── database/      ERD sources, schema notes, and CSV fixtures
├── docs/          Architecture, UML, ADRs, security, testing, operations & academic docs
├── e2e/           Playwright end-to-end & axe-core accessibility test suite
├── load/          k6 performance test scripts
└── deploy/        Ubuntu 24.04 VPS templates (Nginx, Supervisor, cron, backup/restore)
```

## Quick Start (Local Development)

### Prerequisites
- PHP 8.4+ (with `pdo_mysql`, `mbstring`, `intl`, `openssl`, `sodium`, `gd`, `zip`, `bcmath`)
- Composer 2.x
- Node.js 22+ & npm
- MySQL 8.0 (`oes_dev`, `oes_test`, `oes_e2e`)
- Redis 7+ (via `predis/predis`)
- Mailpit (optional, SMTP `127.0.0.1:1025`, UI `http://127.0.0.1:8025`)

### Backend Setup
```bash
cd backend
cp .env.example .env
composer install
php artisan key:generate
php artisan migrate:fresh --seed
php artisan serve --port=8000
```

Create an administrator account via CLI:
```bash
php artisan oes:admin:create
```

### Frontend Setup
```bash
cd frontend
cp .env.example .env
npm ci
npm run dev
```

Open `http://localhost:5173`.

## Running Tests

```bash
# Backend (Pest against MySQL oes_test)
cd backend && php artisan test
./vendor/bin/pint --test
./vendor/bin/phpstan analyse

# Frontend (ESLint, TypeScript, Vitest, Build)
cd frontend && npm run lint && npm run typecheck && npm run test -- --run && npm run build

# End-to-End (Playwright + axe-core against MySQL oes_e2e)
cd e2e && npx playwright test
```

## Documentation Index

- **Status & Defects:** [docs/project-status.md](docs/project-status.md), [docs/defect-register.md](docs/defect-register.md)
- **Requirements & UML:** [docs/requirements-traceability.md](docs/requirements-traceability.md), [docs/uml-changes.md](docs/uml-changes.md), [docs/uml/](docs/uml/)
- **Architecture & Decisions:** [docs/architecture/architecture.md](docs/architecture/architecture.md), [docs/architecture/state-management.md](docs/architecture/state-management.md), [docs/architecture/decision-records/](docs/architecture/decision-records/)
- **Database & API:** [docs/database-schema.md](docs/database-schema.md), [docs/api-documentation.md](docs/api-documentation.md), [docs/api/openapi.yaml](docs/api/openapi.yaml)
- **Security & Privacy:** [docs/security/threat-model.md](docs/security/threat-model.md), [docs/security/security-requirements.md](docs/security/security-requirements.md), [docs/data-privacy.md](docs/data-privacy.md)
- **Testing & Operations:** [docs/testing/test-strategy.md](docs/testing/test-strategy.md), [docs/testing/performance-test-report.md](docs/testing/performance-test-report.md), [docs/testing/accessibility-test-report.md](docs/testing/accessibility-test-report.md), [docs/security/hardening-checklist.md](docs/security/hardening-checklist.md), [docs/operations/deployment-runbook.md](docs/operations/deployment-runbook.md)
- **Academic Submission & Defense:** [docs/academic-project-report.md](docs/academic-project-report.md) ([PDF](docs/academic/Academic_Project_Report.pdf), [DOCX](docs/academic/Academic_Project_Report.docx)), [docs/viva-preparation.md](docs/viva-preparation.md)

## Academic Project Team

Department of Computer Science & Engineering:
- Khandaker Mostafizur Rahman (ID: `2233081416`)
- Noorjahan Khatun (ID: `2233081401`)
- Sumaiya (ID: `2241081241`)
