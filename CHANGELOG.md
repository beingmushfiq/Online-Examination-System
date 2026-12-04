# Changelog

All notable changes to the Online Examination System are documented in this file.
This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Phase 0 — Discovery & Architecture
- Preserved original UML specification under `docs/uml/original/`.
- Authored Mermaid recreations and extended diagrams for Use Case, Class, Sequence, and Activity views.
- Authored system architecture, state machines, exam/attempt lifecycle specs, data integrity model, and ADRs 0001–0012.
- Authored OWASP ASVS 5.0.0 / Top 10:2025 threat model, security requirements, testing strategy, requirements traceability, data privacy policy, and OpenAPI 3.1 baseline.

### Phase 1 — Foundation
- Initialized monorepo, GitHub repository, and multi-job CI pipeline.
- Built Laravel 13 API foundation with Sanctum stateful SPA auth, Admin TOTP MFA + recovery codes, sudo mode, progressive login lockouts, security headers, request correlation, and append-only audit logs.
- Built React + TypeScript SPA with Tailwind v4 light-first editorial design system, accessible Radix UI primitives, TanStack Query client, authentication flows, account security management, and Student/Admin workspace shells.
- Configured Playwright + axe-core E2E harness with initial auth and authorization workflows.
