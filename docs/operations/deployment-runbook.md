# Deployment Runbook (Ubuntu 24.04 VPS)

**Status:** Baseline Design (Phase 0 — Templates authored Phase 7, live VPS deployment in Phase 8)

Target architecture: Ubuntu 24.04 LTS, Nginx (TLS via Let's Encrypt), PHP-FPM 8.4/8.5, MySQL 8.0, Redis 7, Supervisor (`queue:work`), cron (`schedule:run`). Same-site subdomains `app.example.com` (SPA) and `api.example.com` (API). Automated via GitHub Actions SSH workflows once VPS secrets are configured.
