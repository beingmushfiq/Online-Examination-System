# Operational Monitoring Specification

**Status:** Baseline Design (Phase 0 — Implemented across Phases 5–7)

Key signals tracked: API latency & 5xx rate, MySQL connectivity/connections, Redis connectivity, queue depth, `failed_jobs` count, `scheduler_heartbeats` freshness (<= 2 minutes), examination finalization lag (`finalized_at - expires_at`), and authentication failure spikes.
