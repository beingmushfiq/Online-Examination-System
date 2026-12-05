# Installation & Local Development Guide

This guide covers full local setup on Windows (Laragon/XAMPP), macOS, and Linux.

---

## 1. Prerequisites

| Dependency | Version | Purpose |
| --- | --- | --- |
| **PHP** | `8.4` or `8.5` | Laravel 13 runtime (`pdo_mysql`, `mbstring`, `intl`, `openssl`, `sodium`, `gd`, `zip`, `bcmath`) |
| **Composer** | `2.x` | PHP dependency management |
| **Node.js & npm** | `22+` | Frontend Vite build, Vitest, Redocly OpenAPI lint, and Playwright E2E |
| **MySQL** | `8.0+` | Primary ACID store (`oes_dev`, `oes_test`, `oes_e2e`) |
| **Redis** | `7.x` (or `5+` on Laragon Windows) | Rate limiting, progressive login lockouts, TOTP replay defense, `Idempotency-Key` cache locks |
| **Mailpit** *(Optional)* | Latest | Local SMTP capture on `127.0.0.1:1025` (UI `http://127.0.0.1:8025`) for password reset links |

---

## 2. Database Provisioning

Create isolated schemas in MySQL 8.0 for local development, automated Pest integration testing, and Playwright E2E testing:

```sql
CREATE DATABASE IF NOT EXISTS oes_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS oes_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS oes_e2e CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Start MySQL (`127.0.0.1:3306`) and Redis (`127.0.0.1:6379`).

---

## 3. Backend Setup (`backend/`)

```bash
cd backend
cp .env.example .env
composer install
php artisan key:generate
```

Verify key `.env` entries ([`backend/.env.example`](../backend/.env.example)):

```env
APP_URL=http://localhost:8000
APP_TIMEZONE=UTC
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=oes_dev
SESSION_DRIVER=database
SESSION_DOMAIN=null
CACHE_STORE=redis
REDIS_CLIENT=predis
FRONTEND_URL=http://localhost:5173
SANCTUM_STATEFUL_DOMAINS=localhost:5173,127.0.0.1:5173,localhost:4173,127.0.0.1:4173
OES_DISPLAY_TIMEZONE=Asia/Dhaka
OES_ADMIN_MFA_REQUIRED=false
```

Run migrations and seed demo users (`toufiq@gmail.com`, `admin@gmail.com`, `@oes.local` fixtures, and the sample `CSE-301` examination):

```bash
php artisan migrate:fresh --seed
```

Start the API server, queue worker (optional for deadline jobs locally), and scheduler:

```bash
php artisan serve --port=8000
php artisan queue:work
```

*(Optional CLI Admin Provisioning bypassing HTTP registration rules):*
```bash
php artisan oes:admin:create
```

---

## 4. Frontend Setup (`frontend/`)

```bash
cd frontend
cp .env.example .env
npm ci
npm run dev
```

Open `http://localhost:5173` in your browser. Ensure the hostname matches `SANCTUM_STATEFUL_DOMAINS` (`localhost:5173` or `127.0.0.1:5173`).

---

## 5. E2E Environment Setup (`e2e/`)

For running Chromium E2E and WCAG 2.2 AA accessibility scans:

```bash
cd backend
cp .env.e2e.example .env.e2e

cd ../frontend
npm run build

cd ../e2e
npm ci
npx playwright install chromium
npx playwright test
```

---

## 6. Common Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `419 CSRF_MISMATCH` in local dev | Origin host differs (`localhost` vs `127.0.0.1`) or `SESSION_DOMAIN` pinned improperly | Keep `SESSION_DOMAIN=null` in `backend/.env` and visit the exact origin configured in `SANCTUM_STATEFUL_DOMAINS`. |
| `Redis connection refused` | Redis daemon is stopped | Start `redis-server` (`127.0.0.1:6379`) and verify `GET /api/v1/health/ready`. |
| Port `5173` / `4173` already bound | Vite configures `strictPort: true` | Terminate stale Node processes occupying `5173` or `4173` before starting Vite. |
