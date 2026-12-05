# Production Deployment & Maintenance Guide

**Target Environment:** Ubuntu 24.04 LTS VPS (Nginx, PHP 8.5-FPM, MySQL 8.0, Redis 7, Supervisor, Cron)  
**Repository Blueprints:** [`deploy/`](../deploy/) · [`deployment-runbook.md`](operations/deployment-runbook.md) · [`backup-restore.md`](operations/backup-restore.md)

---

## 1. Provided Deployment Artifacts

| File | Purpose |
| --- | --- |
| [`deploy/env/.env.production.example`](../deploy/env/.env.production.example) | Hardened production backend `.env` (`APP_DEBUG=false`, `SESSION_SECURE_COOKIE=true`, `OES_ADMIN_MFA_REQUIRED=true`, TLS domains) |
| [`deploy/nginx/app.example.com.conf`](../deploy/nginx/app.example.com.conf) | SPA Nginx TLS vhost with static asset caching, `try_files`, and strict frontend security headers |
| [`deploy/nginx/api.example.com.conf`](../deploy/nginx/api.example.com.conf) | Laravel API Nginx TLS vhost routing `/api` & `/sanctum/csrf-cookie` cleanly to PHP-FPM |
| [`deploy/php/oes-fpm.conf`](../deploy/php/oes-fpm.conf) | Tuned `php-fpm` worker pool configuration |
| [`deploy/supervisor/oes-worker.conf`](../deploy/supervisor/oes-worker.conf) | Persistent Supervisor process config running `php artisan queue:work` for `FinalizeAttemptAtDeadline` jobs |
| [`deploy/cron/oes-scheduler`](../deploy/cron/oes-scheduler) | Runs `php artisan schedule:run` every minute (`attempts:reconcile-overdue`, `results:release-due`) & triggers daily backups |
| [`deploy/scripts/deploy-vps.sh`](../deploy/scripts/deploy-vps.sh) | Atomic zero-downtime release script (`composer install --no-dev`, `npm run build`, `migrate --force`, cache rebuild, worker restart) |
| [`deploy/scripts/backup-mysql.sh`](../deploy/scripts/backup-mysql.sh) & [`.ps1`](../deploy/scripts/backup-mysql.ps1) | Single-transaction MySQL dump with SHA-256 checksum and optional non-destructive schema restore verification |
| [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) | Manual `workflow_dispatch` GitHub Actions SSH release workflow |

---

## 2. Production Pre-Cutover Checklist

1. Copy `deploy/env/.env.production.example` to the server shared `.env` and populate unique secrets (`APP_KEY`, DB credentials, Redis password, real HTTPS `APP_URL`, `FRONTEND_URL`, `SANCTUM_STATEFUL_DOMAINS`, `CORS_ALLOWED_ORIGINS`, SMTP credentials).
2. Ensure `OES_ADMIN_MFA_REQUIRED=true`, `SESSION_SECURE_COOKIE=true`, and provision the initial production admin via CLI (`php artisan oes:admin:create`), immediately completing TOTP enrollment at `/account/mfa-enroll`.
3. Provision SSL/TLS certificates (e.g., Let's Encrypt Certbot) and install the `deploy/nginx/*.conf`, `deploy/php/oes-fpm.conf`, `deploy/supervisor/oes-worker.conf`, and `deploy/cron/oes-scheduler` configs.
4. Run initial migration cleanly (**never run `DatabaseSeeder` in production**—`DatabaseSeeder` explicitly aborts outside `local`/`e2e`/`testing`).
5. Verify `/api/v1/health/live`, `/api/v1/health/ready`, run a live MySQL backup/restore drill (`VERIFY_RESTORE=true`), and execute `load/exam-load-test.js` (`k6`) + OWASP ZAP Baseline Scan against the live HTTPS staging endpoint prior to public traffic cutover.

---

## 3. Maintenance & Recovery Commands

```bash
# Reconcile overdue in-progress attempts manually
php artisan attempts:reconcile-overdue

# Release results due under after_exam_closes policy
php artisan results:release-due

# Consistent backup with isolated schema restore verification
VERIFY_RESTORE=true ./deploy/scripts/backup-mysql.sh
```
