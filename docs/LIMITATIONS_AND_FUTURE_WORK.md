# Limitations & Future Work

This document distinguishes current system boundaries verified in code from prospective enhancements.

---

## 1. Current Scope Boundaries & Limitations

1. **Question Format Limitation:** The domain model, `ScoreCalculator`, `QuestionCsvService`, and Exam Runner currently support single-choice 4-option (`A`–`D`) MCQs only. Multiple-response (multi-select), true/false, fill-in-the-blank, coding sandboxes, and manual essay grading are not implemented.
2. **Media & Rich Math Authoring:** Question prompts and options are stored as plain text strings rendered safely without HTML sinks (`react/no-danger` enforced). Embedded diagrams/images and inline LaTeX math rendering are not yet included in snapshot schemas.
3. **Email Verification Lifecycle When Enabled:** Enabling `OES_EMAIL_VERIFICATION=true` registers new accounts as `pending_verification` without opening an authenticated session (`AuthController::register`), preventing accidental `403` errors; however, dedicated self-service email verification link consumption and resend endpoints are not yet implemented.
4. **Live VPS, `k6` & OWASP ZAP Cutover:** Production deployment templates (`deploy/`), load test scripts (`load/exam-load-test.js`), and runbooks are authored and tested locally via MySQL/Redis/Playwright/concurrency drills, but live public HTTPS deployment, external `k6` stress runs, and dynamic OWASP ZAP scans await live VPS domain provisioning.
5. **No Webcam / OS Lockdown Proctoring:** Academic integrity currently relies on server-authoritative timers, shuffled questions/options, stripped answer keys, single-tab lease locks (`BroadcastChannel` + SHA-256 lease tokens), and audit logs—not invasive browser extensions or video surveillance.

---

## 2. Planned Future Enhancements

- **Self-Service Verification & Passwordless Links:** Signed verification URLs (`/auth/email/verify/{id}/{hash}`) and resend throttling when `OES_EMAIL_VERIFICATION=true`.
- **Extended Question Types & Immutable Media Snapshots:** Schema support for `multiple_select` (partial scoring), `numeric_tolerance`, and content-addressed immutable asset attachments inside `exam_version_questions`.
- **LaTeX / KaTeX STEM Rendering:** Safe client-side mathematical typesetting inside question prompts and explanations without relaxing CSP or enabling raw HTML injection.
- **Automated Staging Load & DAST Pipeline:** Integrating `k6` thresholds and OWASP ZAP baseline scans into staging CI deployments before production promotion.
- **Course / Cohort Enrollment Scoping:** Assigning exams to specific student batches or course sections rather than all active registered students.
