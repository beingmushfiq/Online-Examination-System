# Backup & Recovery Policy

**Status:** Baseline Design (Phase 0 — Scripted and locally restoration-drilled in Phase 7)

- Automated daily encrypted `mysqldump --single-transaction --routines --triggers` backups stored off-host with 30-day rolling retention and restricted permissions.
- Target objectives (academic/VPS deployment): RPO <= 24 hours (daily dump + binlog option), RTO <= 60 minutes.
- Restoration is demonstrated against an isolated staging/test database — never overwritten onto production.
