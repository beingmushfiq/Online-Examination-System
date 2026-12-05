# Documentation Index — Online Examination System

Welcome to the canonical technical and academic documentation directory for the **Online Examination System**.

---

## 1. Essential Technical Documentation

| Document | Scope |
| --- | --- |
| [**PROJECT_OVERVIEW.md**](PROJECT_OVERVIEW.md) | Objectives, UML & enhancement scope (`UML-01`–`ADV-11`), actor boundaries, and system constraints |
| [**SYSTEM_ARCHITECTURE.md**](SYSTEM_ARCHITECTURE.md) | Deployment topology, Laravel middleware/Policy/Domain layers, React/TanStack Query offline architecture, sequence flows |
| [**DATABASE_DESIGN.md**](DATABASE_DESIGN.md) | Mermaid ERD & full column/constraint reference across all 11 migrations (17 physical MySQL 8.0 InnoDB tables) |
| [**API_DOCUMENTATION.md**](API_DOCUMENTATION.md) | Authentication, Sanctum CSRF, `Idempotency-Key`, `X-Attempt-Lease`, error codes, rate limiters, & complete `/api/v1` catalogue |
| [**INSTALLATION_GUIDE.md**](INSTALLATION_GUIDE.md) | Local Windows (Laragon), Linux & macOS setup, `.env`, MySQL/Redis provisioning, seeding, queues, and troubleshooting |
| [**USER_MANUAL.md**](USER_MANUAL.md) | Step-by-step workflows for Students (`toufiq@gmail.com`) and Administrators (`admin@gmail.com`) |
| [**TESTING_REPORT.md**](TESTING_REPORT.md) | Verified outcomes across Pest (`71` tests / `500` assertions), Larastan L6 (`147/147`), Vitest (`41`), Playwright/axe (`11`), OpenAPI lint |
| [**SECURITY_REPORT.md**](SECURITY_REPORT.md) | OWASP ASVS controls, MFA/Sudo/CSRF/IDOR defenses, and closed Phase 9 audit findings (`F-01`–`F-08`) |
| [**DEPLOYMENT_GUIDE.md**](DEPLOYMENT_GUIDE.md) | Ubuntu 24.04 VPS templates (`deploy/`), Nginx/PHP-FPM/Supervisor/Cron setup, backup/restore drills |
| [**LIMITATIONS_AND_FUTURE_WORK.md**](LIMITATIONS_AND_FUTURE_WORK.md) | Transparent boundary between implemented capabilities, staging-pending checks, and future roadmap |
| [**CHANGELOG.md**](../CHANGELOG.md) | Versioned engineering log from Phase 0 through Phase 9 |

---

## 2. Academic Submission Package

| Document | Purpose |
| --- | --- |
| [**ACADEMIC_PROJECT_REPORT.md**](ACADEMIC_PROJECT_REPORT.md) | Formal 7-chapter university project report (institution/supervisor placeholders highlighted cleanly where absent from repo) |
| [**SRS.md**](SRS.md) | IEEE 830 / ISO 29148 Software Requirements Specification |
| [**VIVA_PREPARATION.md**](VIVA_PREPARATION.md) | 2-minute defense pitch, live demo walkthrough, architecture rationale, and technical Q&A |
| [*Legacy Compiled Reports*](academic/Academic_Project_Report.pdf) | Phase 8 exported [PDF](academic/Academic_Project_Report.pdf) & [DOCX](academic/Academic_Project_Report.docx) snapshots |

---

## 3. Specifications, UML, ADRs & UI Screenshots

- **OpenAPI 3.1 Contract:** [api/openapi.yaml](api/openapi.yaml)
- **UML Diagrams:** [uml/original/Online_Examination_System_UML_Diagrams.pdf](uml/original/Online_Examination_System_UML_Diagrams.pdf) · [use-case.md](uml/use-case.md) · [class.md](uml/class.md) · [sequence.md](uml/sequence.md) · [activity.md](uml/activity.md) · [uml-changes.md](uml-changes.md)
- **Architecture Decision Records (`ADR-0001`–`ADR-0012`):** [architecture/decision-records/README.md](architecture/decision-records/README.md)
- **Security Threat Model & Checklists:** [security/threat-model.md](security/threat-model.md) · [security/security-requirements.md](security/security-requirements.md) · [security/security-review.md](security/security-review.md) · [security/hardening-checklist.md](security/hardening-checklist.md)
- **Traceability & Defects:** [requirements-traceability.md](requirements-traceability.md) · [defect-register.md](defect-register.md) · [project-status.md](project-status.md)
- **Captured UI Screenshots:** [`docs/screenshots/`](screenshots/)
