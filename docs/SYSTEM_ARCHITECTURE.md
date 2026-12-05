# System Architecture — Online Examination System

**Last Updated:** 2026-12-06  
**Cross-References:** [ADRs 0001–0012](architecture/decision-records/README.md) · [Attempt Lifecycle](architecture/attempt-lifecycle.md) · [Exam Lifecycle](architecture/exam-lifecycle.md) · [State Management](architecture/state-management.md)

---

## 1. High-Level Deployment Topology

```mermaid
flowchart LR
  subgraph Browser["Client Browser"]
    SPA["React 19.3 + TypeScript SPA\n(Tailwind v4, TanStack Query 5, Motion, GSAP)"]
  end

  subgraph ReverseProxy["Edge Proxy (Production Blueprint)"]
    Nginx["Nginx TLS 1.2/1.3\nCSP, HSTS, Static Bundle"]
  end

  subgraph Backend["Application Tier (Laravel 13 / PHP 8.4+)"]
    API["REST API (/api/v1/*)\nSanctum Stateful Cookies + CSRF"]
    Worker["Supervisor Queue Worker\n(queue:work — FinalizeAttemptAtDeadline)"]
    Cron["Laravel Scheduler\n(everyMinute: attempts:reconcile-overdue, results:release-due)"]
  end

  subgraph DataTier["Persistence & Coordination"]
    MySQL[("MySQL 8.0 InnoDB\nACID Storage, FOR UPDATE Locks, Sessions, Jobs")]
    Redis[("Redis 7 (predis)\nRate Limiters, Lockout, TOTP Replay, Idempotency Locks")]
    SMTP["SMTP / Mailpit (Local)"]
  end

  SPA -- "HTTPS JSON + XSRF-TOKEN + Idempotency-Key" --> Nginx
  Nginx --> API
  API --> MySQL
  API --> Redis
  API --> SMTP
  Worker --> MySQL
  Worker --> Redis
  Cron --> API
```

---

## 2. Backend Layered Architecture (`backend/app`)

### 2.1 Middleware Pipeline (`bootstrap/app.php` & `Http/Middleware/`)

1. **Global API Prepends:**
   - `AssignRequestId`: Validates incoming `X-Request-Id` UUIDs or issues a new UUIDv4 and injects it into responses and logs.
   - `SecurityHeaders`: Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'`, and HTTPS HSTS when secure.
   - `statefulApi()` (Sanctum): Enables first-party encrypted cookie sessions + CSRF token validation (`X-XSRF-TOKEN`) and CORS allowlisting (`config/cors.php`).
2. **Route-Scoped Security Middleware:**
   - `account.active` (`EnsureAccountActive`): Logs out and blocks `suspended`, `deactivated`, or `pending_verification` users (`403`).
   - `role:{student|admin}` (`EnsureRole`): Enforces strict workspace isolation and writes `AuditAction::AuthorizationDenied` on crossing boundaries.
   - `mfa.required` (`RequireMfa`): Blocks Admin Studio access if `OES_ADMIN_MFA_REQUIRED=true` and TOTP is unconfirmed (`403 MFA_ENROLLMENT_REQUIRED`).
   - `sudo` (`RequireSudo`): Enforces 15-minute `SudoModeService` verification (`403 SUDO_REQUIRED`) on high-risk actions.
   - `idempotent` (`EnforceIdempotencyKey`): Deduplicates `POST` retries carrying `Idempotency-Key` via Redis/Cache atomic locks, returning cached responses (`X-Idempotent-Replay: true`) or `409 IDEMPOTENCY_CONFLICT` on mismatched payloads.

### 2.2 Authorization, Validation & Domain Services

- **Form Requests (`Http/Requests/`):** Every mutating request and filtered list/export request (`Concerns/FilterQueryRequest`, `ImportQuestionsCsvRequest`, `StoreExamRequest`, `SaveAnswerRequest`, etc.) validates strict types, enums, dates (`Y-m-d`), file sizes (`<= 2 MiB`), MIME types, and authorization predicates before reaching controllers.
- **Policies & Gates (`Policies/`, `AppServiceProvider.php`):** Explicit resource policies (`CategoryPolicy`, `QuestionPolicy`, `ExamPolicy`, `ExamAttemptPolicy`, `ResultPolicy`, `UserGovernancePolicy`) plus `access-admin-studio` gate execute inside controllers alongside route middleware.
- **Domain Services (`app/Domain/`):**
  - `Auth`: `LoginService` (dummy hash constant-time defense + Redis progressive lockout `60s/300s/900s`), `MfaService` (TOTP + 10 single-use recovery codes + single-window replay cache), `PasswordPolicy`, `SudoModeService`.
  - `Questions`: `CategoryService`, `QuestionService`, `QuestionCsvService` (500-row batch, duplicate detection, dry-run/atomic commit).
  - `Exams`: `ExamDraftService`, `ExamPublicationService` (atomic snapshot freeze into `exam_versions` + `exam_version_questions`), `ExamLifecycleService`, `ExamAvailability`.
  - `Attempts` & `Scoring`: `AttemptStartService` (`random_int()` shuffles, delayed `FinalizeAttemptAtDeadline` dispatch), `AttemptLeaseService`, `AnswerService` (`base_revision` optimistic locking), `DeadlinePolicy`, `AttemptFinalizationService` (`lockForUpdate()`), `AttemptLifecycleService` (`voidAttempt`), `ScoreCalculator`.
  - `Results` & `Accounts`: `ResultVisibilityService`, `ResultReleaseService` (triggers `ResultReleasedNotification`), `AccountStatusService` (transactionally revokes sessions and voids active attempts), `AdminProvisioningService`.
  - `Support` & `Audit`: `CsvSanitizer` (OWASP formula-prefix neutralization), `SqlLike` (`!` portable `LIKE` wildcard escaping), `AuditLogger` (redacted metadata + IP anonymization).

---

## 3. Examination Timing & Submission Data Flow

```mermaid
sequenceDiagram
  autonumber
  participant S as Student Browser (React)
  participant API as Laravel API
  participant DB as MySQL 8 (InnoDB)
  participant Q as Redis/Queue Worker

  S->>API: POST /student/exams/{exam}/attempts (Idempotency-Key)
  API->>DB: TX + lockForUpdate (user, exam, check active_key & quota)
  DB-->>API: ExamAttempt (expires_at UTC) + AttemptQuestions + lease_token
  API->>Q: Dispatch FinalizeAttemptAtDeadline(expires_at)
  API-->>S: 201 Created + server_time + lease_token

  loop Answer Selection / Heartbeat
    S->>API: PUT /student/attempts/{a}/answers/{q} (X-Attempt-Lease + base_revision)
    API->>DB: Verify lease_token_hash + expires_at + 2s grace + revision match
    DB-->>API: Updated revision
    API-->>S: 200 Saved
  end

  alt Manual / Timer Submit
    S->>API: POST /student/attempts/{a}/submit (Idempotency-Key)
    API->>DB: TX + SELECT ... FOR UPDATE on exam_attempts
    DB-->>API: Insert single Result (UNIQUE attempt_id) + clear active_key
    API-->>S: 200 Finalized (Result visibility applied)
  else Browser Closed Before Deadline
    Q->>API: FinalizeAttemptAtDeadline OR Cron attempts:reconcile-overdue
    API->>DB: TX + SELECT ... FOR UPDATE -> score & emit Result (idempotent)
  end
```

---

## 4. Frontend Layered Architecture (`frontend/src`)

- **`lib/api/` (`client.ts`, `error.ts`, `types.ts`):** Single Axios instance configured with `withCredentials: true`, `withXSRFToken: true`, CSRF cookie pre-bootstrapping, `Idempotency-Key` generator (`createIdempotencyKey`), `FormData` header unsetting (`apiPostForm`), `Blob` JSON error unwrapping, request cancellation (`AbortSignal` pass-through preserving `axios.isCancel`), `419` CSRF state reset, and `401` `oes:session-expired` event broadcast.
- **`lib/query/` (`client.ts`, `keys.ts`):** TanStack Query v5 configured with `retry: false` on mutations and max 2 bounded retries on safe transient `GET` failures; centralized hierarchical `queryKeys`.
- **`lib/theme/` (`theme.tsx`) & `styles/` (`tokens.css`):** Pre-hydration theme resolver (`light | dark | system`), CSS variable token design system (`Newsreader`, `Plus Jakarta Sans Variable`, `JetBrains Mono Variable`), WCAG 2.2 AA contrast pairings, circular View Transitions toggle, and `prefers-reduced-motion` support.
- **`features/student/attemptQueue.ts`:** Tab-scoped `sessionStorage` offline answer queue retaining earliest unsynced `base_revision` and automatic sequential replay upon `online` reconnection, coordinated with `BroadcastChannel` single-tab takeover protection.
- **`features/admin/` & `features/student/`:** Lazy-loaded workspace routes protected by `RequireAuth` and `RequireRole` UI guards (purely UX guards mirroring authoritative backend middleware/policies).
