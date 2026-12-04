# System Architecture

**Status:** Baseline Design (Phase 0 — Updated per phase)

## 1. High-Level Topology

```mermaid
flowchart LR
  subgraph Client["Browser"]
    SPA["React 19 + TypeScript SPA\n(app.example.com)"]
  end

  subgraph Edge["Reverse Proxy"]
    Nginx["Nginx\nTLS, HSTS, CSP, Static Assets"]
  end

  subgraph Backend["Application Tier (api.example.com)"]
    API["Laravel 13 REST API\n(PHP-FPM)"]
    Worker["Queue Worker\n(Supervisor: queue:work)"]
    Cron["Scheduler\n(cron: schedule:run)"]
  end

  subgraph Infra["Persistence & Services"]
    MySQL[("MySQL 8.0\nDomain Tables, Sessions, Jobs")]
    Redis[("Redis 7\nCache, Rate Limits, Atomic Locks")]
    SMTP["SMTP / Mailpit (Local)"]
  end

  SPA -- "HTTPS + Stateful Cookies + XSRF-TOKEN" --> Nginx
  Nginx --> API
  API --> MySQL
  API --> Redis
  API --> SMTP
  Worker --> MySQL
  Worker --> Redis
  Worker --> SMTP
  Cron --> API
```

## 2. Backend Layered Architecture (`backend/app`)

1. **HTTP Transport Layer (`Http/Controllers/Api/V1`, `Http/Middleware`, `Http/Requests`, `Http/Resources`):**
   - Thin controllers that delegate immediately to domain services.
   - Dedicated Form Requests enforce strict allowlisted validation on every write endpoint.
   - Middleware enforces request correlation (`AssignRequestId`), security headers (`SecurityHeaders`), active account status (`EnsureAccountActive`), role checks (`EnsureRole`), mandatory admin MFA (`RequireMfa`), and sensitive-action re-authentication (`RequireSudo`).
   - Separate `Student/` and `Admin/` API Resources guarantee answer keys are structurally excluded from student payloads.
2. **Authorization Layer (`Policies/`):**
   - Object-level authorization (`ExamPolicy`, `ExamAttemptPolicy`, `ResultPolicy`, `QuestionPolicy`, `UserPolicy`) ensures students can only read or mutate their own attempts and results.
3. **Domain Service Layer (`Domain/`):**
   - Pure calculation and decision services (`ScoreCalculator`, `DeadlinePolicy`, `ExamAvailability`) have zero HTTP coupling and are unit-tested exhaustively at boundaries.
   - Transactional orchestration services (`ExamPublicationService`, `AttemptStartService`, `AnswerService`, `AttemptLeaseService`, `AttemptFinalizationService`, `AttemptLifecycleService`, `AccountStatusService`) own all state transitions and MySQL row locks.
4. **Persistence & Async Layer (`Models/`, `Jobs/`, `Console/Commands/`):**
   - Models enforce immutability guards (`ExamVersion`, `Result` scores, `AuditLog`) and ULID `public_id` route binding (`HasPublicId`).
   - Database-backed queues execute `FinalizeAttemptAtDeadline`, `ReleaseDueResults`, `ProcessQuestionImport`, and `GenerateResultsExport`.
   - Cron-invoked `attempts:reconcile-overdue` guarantees overdue attempts finalize even if a delayed job was dropped or delayed.

## 3. Frontend Layered Architecture (`frontend/src`)

- **`app/`:** Providers (`QueryClientProvider`, Toast, Theme), React Router with `RequireAuth`, `RequireRole`, `RequireMfaEnrollment`, and `ErrorBoundary`.
- **`lib/api/`:** Single Axios instance configured with `withCredentials: true`, `withXSRFToken: true`, CSRF cookie bootstrap, `X-Request-Id` extraction, and uniform `ApiError` normalization.
- **`lib/query/`:** Centralized TanStack Query key factory, cache invalidation rules, and bounded exponential-backoff retry for safe `GET` requests only.
- **`components/ui/`:** Reusable WCAG 2.2 AA primitives built on Radix UI + Tailwind v4 editorial design tokens.
- **`features/`:** Vertical slices (`auth`, `student`, `exam-session`, `admin-dashboard`, `questions`, `exams`, `results`, `users`, `audit`, `ops`, `settings`) using React Hook Form + Zod for local form state and TanStack Query for server state.

## 4. Architectural Decision Records

All cross-cutting decisions are documented in [decision-records/](decision-records/) (`ADR-0001` through `ADR-0012`).
