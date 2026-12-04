# Data Privacy & Retention Policy

**Status:** Draft (Phase 0 — Academic & Operational Policy; formal legal review required prior to institutional production use)

## 1. Personal Information Collected
Only data strictly required for authentication, examination delivery, and academic record-keeping:
- **Users:** Full name, email address, hashed password, role, account status, last login timestamp.
- **Sessions & Security Logs:** Truncated IP prefix (`/24` IPv4 or `/48` IPv6), SHA-256 hash of User-Agent, session expiry, and correlation `request_id`.
- **Examination Records:** Attempt timestamps, selected MCQ options, computed scores, percentages, and result visibility history.

No phone numbers, national IDs, biometric data, or unnecessary personal attributes are collected.

## 2. Access Controls
- **Students:** Can view only their own profile, active sessions, attempts, and released results.
- **Administrators:** Can view student accounts, attempt histories, and results strictly for academic administration; bulk exports and status changes require Sudo re-authentication and are logged in `audit_logs`.
- **Secrets & Keys:** Passwords, MFA secrets, recovery codes, session IDs, and answer keys are never written to application or audit logs.

## 3. Retention, Deactivation & Anonymization
- **Active Academic Records:** Historical exam versions, attempts, and results are retained for the academic retention window (default: 5 years, configurable by institution).
- **Account Deactivation:** Deactivating an account revokes all sessions and blocks future login while preserving anonymized or historical examination records required for academic audit integrity.
- **Data Export:** Restricted to authorized administrators under Sudo Mode with CSV formula-injection neutralization and audit logging.
- **Backups:** Encrypted off-host database backups follow a rolling 30-day retention policy with restricted access.

> **Disclaimer:** This document defines technical privacy controls for a university software engineering project and does not constitute formal legal compliance certification (e.g., GDPR/FERPA legal sign-off).
