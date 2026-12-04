# Health Checks Specification

**Status:** Baseline Design (Phase 0 — Public endpoints implemented Phase 1; Admin Ops health implemented Phase 6)

- `GET /api/v1/health/live` (Public): returns `200 { status: "ok" }` with no infrastructure metadata.
- `GET /api/v1/health/ready` (Public): verifies MySQL `SELECT 1` and Redis `PING`; returns `200 { status: "ready" }` or `503 { status: "unavailable" }` without exposing hostnames, versions, or stack traces.
- `GET /api/v1/admin/ops/health` (Admin only, Phase 6): queue backlog, failed job count, and latest `scheduler_heartbeats` timestamp.
