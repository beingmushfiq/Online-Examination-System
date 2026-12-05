# Production Deployment Runbook (Ubuntu 24.04 VPS)

**Status:** Deployment Infrastructure Complete (Phase 8 — Ready for Target Host Secrets)  
**Target Topology:** Ubuntu 24.04 LTS, Nginx (TLS 1.2/1.3 via Let's Encrypt), PHP-FPM 8.5, MySQL 8.0, Redis 7, Supervisor (`queue:work`), Cron (`schedule:run` + nightly MySQL backups). Same-site subdomains `app.example.com` (SPA) and `api.example.com` (API) share `.example.com` `HttpOnly` Sanctum cookies.

---

## 1. Repository Deployment Artifacts (`deploy/`)

| File | Purpose |
|---|---|
| `deploy/nginx/app.example.com.conf` | Serves Vite-built SPA (`frontend/dist/`), immutable asset cache, strict CSP without `unsafe-inline` scripts, TLS + HSTS |
| `deploy/nginx/api.example.com.conf` | Proxies Laravel API (`backend/public/index.php`) to PHP-FPM Unix socket, HSTS, security headers |
| `deploy/php/oes-fpm.conf` | Dedicated `www-data` FPM pool with OPcache enabled and `expose_php = Off` |
| `deploy/supervisor/oes-worker.conf` | Runs 2 persistent `php artisan queue:work database` workers for delayed deadline finalization |
| `deploy/cron/oes-scheduler` | Triggers `php artisan schedule:run` every minute (`attempts:reconcile-overdue`, `results:release-due`) + daily backups |
| `deploy/env/.env.production.example` | Production `.env` template (`APP_DEBUG=false`, `SESSION_SECURE_COOKIE=true`, `OES_ADMIN_MFA_REQUIRED=true`) |
| `deploy/scripts/deploy-vps.sh` | Idempotent deployment script (`migrate --force`, cache rebuild, frontend build, worker restart, health check) |
| `deploy/scripts/backup-mysql.sh` | Compressed InnoDB consistent dump (`.sql.gz`) + SHA-256 checksum + optional isolated restore drill |
| `.github/workflows/deploy.yml` | Manual `workflow_dispatch` SSH deployment workflow parameterized by GitHub Environment secrets |

---

## 2. Initial Ubuntu 24.04 Server Provisioning

1. **System Packages**: Install Nginx, PHP 8.5 (`fpm`, `mysql`, `mbstring`, `intl`, `bcmath`, `gd`, `zip`, `xml`, `curl`), MySQL 8.0, Redis 7, Composer, Node.js 22 LTS, Supervisor, and Certbot.
2. **Database & Least-Privilege Users**:
   - Create database `oes_prod` (`utf8mb4_unicode_ci`).
   - Create `oes_app@127.0.0.1` (`SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES`) and dedicated `oes_backup@127.0.0.1` (`SELECT, LOCK TABLES, SHOW VIEW, EVENT, TRIGGER`).
3. **Clone & Configure**:
   - Clone repository into `/var/www/oes`.
   - Copy `deploy/env/.env.production.example` to `/var/www/oes/backend/.env`, set strong secrets, generate `APP_KEY` (`php artisan key:generate`), and verify `chown -R www-data:www-data /var/www/oes/backend/storage /var/www/oes/backend/bootstrap/cache`.
4. **Symlink Services**:
   - Nginx: copy `deploy/nginx/*.conf` into `/etc/nginx/sites-available/`, replace `example.com` with target domain, symlink to `sites-enabled/`, run `nginx -t && systemctl reload nginx`, and issue Certbot certificates.
   - PHP-FPM: copy `deploy/php/oes-fpm.conf` to `/etc/php/8.5/fpm/pool.d/` and restart `php8.5-fpm`.
   - Supervisor & Cron: install `deploy/supervisor/oes-worker.conf` and `deploy/cron/oes-scheduler`, then run `supervisorctl reread && supervisorctl update`.
5. **Provision First Administrator**:
   - Run `php artisan oes:admin:create` interactively over SSH and complete TOTP MFA enrollment on first sign-in.

---

## 3. GitHub Actions Deployment & Post-Deploy Smoke Checks

Configure GitHub Environment secrets (`VPS_HOST`, `VPS_USER`, `VPS_PORT`, `VPS_SSH_KEY`, `API_HEALTH_URL`), then trigger `.github/workflows/deploy.yml` via `workflow_dispatch`:

1. **Liveness & Readiness**: `curl -fsS https://api.example.com/api/v1/health/ready` returns `200 OK` verifying live MySQL + Redis connectivity.
2. **Staging Benchmarks & Dynamic Scan**:
   - Execute `k6 run -e BASE_URL=https://api.example.com -e SPA_ORIGIN=https://app.example.com -e AUTH_MODE=login load/exam-load-test.js`.
   - Run OWASP ZAP Baseline scan against staging HTTPS origins before enabling production traffic.
3. **Rollback Procedure**:
   - Put app in maintenance (`php artisan down`), check out previous release commit (`git checkout <prev-sha>`), re-run `composer install --no-dev`, clear/rebuild Laravel caches, restart Supervisor workers, restore pre-deploy MySQL dump if schema rollback is required, and exit maintenance (`php artisan up`).
