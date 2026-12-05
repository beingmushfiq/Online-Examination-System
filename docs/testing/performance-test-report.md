# Performance & Concurrency Test Report

**Last Updated:** 2026-12-05  
**Target Environment:** Staging / Production (`Nginx + PHP-FPM + MySQL 8.0 + Redis`) & Local Concurrency Probe (`oes_e2e`)

## 1. Load Test Suite (`load/exam-load-test.js`)

A multi-stage `k6` load & concurrency suite is located at `load/exam-load-test.js` (with instructions in `load/README.md`). It simulates end-to-end stateful SPA candidate lifecycles:

1. `/sanctum/csrf-cookie` handshake & `XSRF-TOKEN` extraction.
2. Authenticated candidate session creation (`AUTH_MODE=register` or `AUTH_MODE=login` for single-IP pools exceeding `throttle:register`'s `10/hour/IP` cap).
3. Examination catalogue query (`GET /api/v1/student/exams`).
4. Attempt initialization (`POST /api/v1/student/exams/{id}/attempts`) + active tab lease verification.
5. Burst answer persistence (`PUT /api/v1/student/attempts/{attempt}/answers/{question}` with `X-Attempt-Lease` and optimistic `base_revision`).
6. Concurrent idempotent double-submit check (`POST /api/v1/student/attempts/{attempt}/submit`) and result retrieval (`GET /api/v1/student/results/{result}`).

### SLA Gates (`k6` Thresholds)

| Metric | Threshold |
|---|---|
| `http_req_failed` | `< 1%` |
| `checks` | `> 99%` |
| `oes_workflow_errors` | `< 1%` |
| `oes_answer_save_ms` (`p(95)`) | `< 350ms` |
| `oes_submit_ms` (`p(95)`) | `< 600ms` |

## 2. Local Concurrency & Idempotency Probe Results (2026-12-05)

> **Environment Note:** `k6` is not installed in this local Windows development environment, and Windows `php artisan serve` runs single-threaded without PHP-FPM worker pools (creating ~500ms TCP accept queuing under concurrent requests). To validate functional concurrency safety and endpoint responsiveness against real MySQL 8.0 (`oes_e2e`) + Redis before VPS deployment, an 8-worker concurrent Node benchmark mirroring `load/exam-load-test.js` (plus simultaneous parallel double-submit requests per worker) was executed against `php artisan serve --env=e2e`.

| Endpoint / Step | Requests | Server Processing Time (observed log) | End-to-End Client `p50` | End-to-End Client `p95` | Errors / 5xx |
|---|---:|---|---:|---:|---:|
| `GET /sanctum/csrf-cookie` | 8 | ~501–509 ms batch | 752.39 ms | 898.46 ms | 0 |
| `POST /api/v1/auth/register` | 8 | 0.78–1.10 ms (after first) | 628.96 ms | 790.13 ms | 0 |
| `GET /api/v1/student/exams` | 8 | 0.72–2.58 ms (queue bursts ~511ms) | 585.15 ms | 634.69 ms | 0 |
| `POST /api/v1/student/exams/{id}/attempts` | 8 | 0.41–0.83 ms | 666.06 ms | 765.87 ms | 0 |
| `PUT .../answers/{aq}` (`48` saves) | 48 | 0.10–0.22 ms | 503.84 ms | 678.98 ms | 0 |
| `POST .../submit` (`8` parallel double-submit pairs = `16` reqs) | 8 pairs | 0.18–0.60 ms | 892.04 ms | 1387.56 ms | 0 (`0` duplicate results) |

**Total Run Wall Time:** `7401.4 ms` across 8 concurrent workers (`88+` total HTTP requests), `errors: 0`, and `0` duplicate `results` rows generated across 8 simultaneous parallel double-submit race pairs.

### Key Findings & Follow-Up for Multi-Worker Production Staging
1. **Rate Limit Discovery (`throttle:register`):** Initial localhost load attempts tripped `429 Too Many Requests` at 10 registrations/hour/IP (`AppServiceProvider`), confirming Redis rate limiting is active. `load/exam-load-test.js` supports `-e AUTH_MODE=login` with pre-seeded candidate pools for high-VU testing from a single IP.
2. **Response Shape Alignment:** Verified `/api/v1/student/exams` returns `{ data: { exams: [...] } }` and `POST .../attempts` returns `data.attempt.lease_token` directly alongside `questions`.
3. **Production Gate:** Run `k6 run -e BASE_URL=https://<staging-host> -e AUTH_MODE=login load/exam-load-test.js` against the multi-worker Nginx + PHP-FPM container/VPS provisioned in Phase 8 to validate sub-350ms `p(95)` under multi-process parallelism.
