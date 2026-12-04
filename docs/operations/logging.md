# Structured Logging Policy

**Status:** Baseline Design (Phase 0 — Enforced starting Phase 1)

- JSON-structured server logs with mandatory `request_id` context on every request.
- Security/audit events persisted separately in append-only `audit_logs` and dedicated `security` log channel.
- Strictly prohibited from logs: passwords, password confirmations, session IDs, CSRF tokens, TOTP secrets, recovery codes, `correct_answer`, and database credentials.
