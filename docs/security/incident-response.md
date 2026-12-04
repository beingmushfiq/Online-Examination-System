# Incident Response Runbook

**Status:** Baseline Design (Phase 0 — Finalized with live infrastructure details in Phase 7/8)

## Severity Classification
- **SEV-1 (Critical):** Active data breach, answer-key disclosure during live exam, admin account compromise, or total exam outage during a scheduled session.
- **SEV-2 (High):** Queue worker halted (delaying auto-finalization), elevated 5xx error rates, or authentication failures affecting multiple students.
- **SEV-3 (Medium):** Non-critical export failure, single student session issue, or minor UI defect.

## Immediate Containment Procedures
1. **Suspected Compromised Admin Account:**
   - Deactivate or suspend the account immediately (revokes all DB sessions).
   - Rotate `APP_KEY` only if session signing key exposure is suspected (invalidates all sessions globally).
   - Preserve `audit_logs` and Nginx/Laravel logs correlated by `request_id`.
2. **Suspected Answer-Key Disclosure:**
   - Close affected examination immediately (`POST /api/v1/admin/exams/{exam}/close`).
   - Assess scope via `audit_logs` and API access logs; withhold affected results pending review.
3. **Queue Worker Failure During Live Exam:**
   - Verify `attempts:reconcile-overdue` cron task; run `php artisan attempts:reconcile-overdue` manually once DB/worker recovers.
   - Because `AttemptFinalizationService` records effective `submitted_at = expires_at`, delayed finalization preserves scoring and timestamp accuracy.
4. **Post-Incident:** Conduct blameless root-cause review, add regression test, update [defect-register.md](../defect-register.md).
