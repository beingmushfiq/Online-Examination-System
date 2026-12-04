# Regression Checklist

Run before merging major milestones and prior to every staging/production release:
- [ ] All Pest tests pass on MySQL `oes_test` (including concurrency tests in Phase 2+)
- [ ] `pint --test` and `phpstan analyse` pass with zero errors
- [ ] Frontend `lint`, `typecheck`, `vitest`, and `build` pass
- [ ] Playwright E2E suite passes against fresh `oes_e2e` database
- [ ] `axe-core` reports zero critical or serious WCAG 2.2 AA violations
- [ ] `composer audit`, `npm audit --audit-level=high`, and Gitleaks pass
- [ ] OpenAPI specification lints cleanly
- [ ] No answer keys appear in any student API response
- [ ] Audit log entries recorded without sensitive payloads
