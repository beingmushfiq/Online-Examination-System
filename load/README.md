# Load & Concurrency Testing (`k6`)

This directory holds the `k6` load test suite for the Online Examination System API.

## Scope Covered

`exam-load-test.js` simulates realistic concurrent examination traffic end to end:

1. **Sanctum SPA Handshake**: Fetches `/sanctum/csrf-cookie` and extracts `XSRF-TOKEN`.
2. **Candidate Registration**: Creates isolated candidate sessions (`load-<runId>-vu<vu>-iter<iter>@oes.local`).
3. **Catalogue Discovery**: Reads `GET /api/v1/student/exams`.
4. **Attempt Start & Lease Acquisition**: Starts an attempt (`POST /api/v1/student/exams/{id}/attempts`) and acquires the active tab lease (`POST /api/v1/student/attempts/{id}/lease`).
5. **Answer Save Burst**: Sends optimistic-concurrency `PUT` answer updates with `base_revision` and `X-Attempt-Lease`.
6. **Idempotent Submit**: Submits twice to validate zero duplicate result generation and zero HTTP 5xx errors under concurrent retries.

## SLA Thresholds

| Metric | Gate |
| --- | --- |
| `http_req_failed` | `< 1%` |
| `checks` | `> 99%` |
| `oes_answer_save_ms` (`p(95)`) | `< 350ms` |
| `oes_submit_ms` (`p(95)`) | `< 600ms` |

## Prerequisites

- **Do not run against production.** Use a dedicated local/staging MySQL + Redis environment seeded with at least one published exam.
- Rate-limit awareness: `POST /api/v1/auth/register` enforces `10/hour/IP` (`throttle:register`), while `POST /api/v1/auth/login` enforces `10/minute` keyed by `email|ip` and `PUT .../answers/...` allows `120/minute` per `user|attempt`. For multi-VU single-IP load runs, pre-seed `load-vu-1..N@oes.local` accounts and run with `-e AUTH_MODE=login`.

## Running Locally

```powershell
# Linux / macOS / Windows (when k6 is installed)
k6 run -e BASE_URL=http://127.0.0.1:8000 -e SPA_ORIGIN=http://127.0.0.1:5173 load/exam-load-test.js

# Short smoke profile (1 VU, 1 iteration)
k6 run --vus 1 --iterations 1 -e BASE_URL=http://127.0.0.1:8000 -e SPA_ORIGIN=http://127.0.0.1:5173 load/exam-load-test.js
```
