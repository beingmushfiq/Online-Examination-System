#!/usr/bin/env bash
set -euo pipefail

APP_ROOT="${APP_ROOT:-/var/www/oes}"
BACKEND_DIR="${APP_ROOT}/backend"
FRONTEND_DIR="${APP_ROOT}/frontend"
API_HEALTH_URL="${API_HEALTH_URL:-https://api.example.com/api/v1/health/ready}"
BRANCH="${BRANCH:-main}"

echo "[deploy-vps] Fetching latest code from origin/${BRANCH}..."
cd "$APP_ROOT"
git fetch --prune origin "$BRANCH"
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"

echo "[deploy-vps] Entering maintenance mode..."
cd "$BACKEND_DIR"
php artisan down --retry=30 || true

trap 'php artisan up || true' EXIT

echo "[deploy-vps] Installing backend dependencies & running migrations..."
composer install --no-interaction --prefer-dist --optimize-autoloader --no-dev
php artisan migrate --force
php artisan config:cache
php artisan route:cache
php artisan view:cache

echo "[deploy-vps] Building frontend SPA..."
cd "$FRONTEND_DIR"
npm ci --no-audit --no-fund
npm run build

echo "[deploy-vps] Restarting Supervisor workers & reloading PHP-FPM..."
sudo supervisorctl reread
sudo supervisorctl update
sudo supervisorctl restart oes-worker:*
sudo systemctl reload php8.5-fpm

cd "$BACKEND_DIR"
php artisan up
trap - EXIT

echo "[deploy-vps] Verifying readiness endpoint ${API_HEALTH_URL}..."
curl -fsS --max-time 10 "$API_HEALTH_URL"
echo ""
echo "[deploy-vps] Deployment completed cleanly."
