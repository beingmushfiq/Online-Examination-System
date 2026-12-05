import { check, group, sleep } from 'k6';
import http from 'k6/http';
import { Rate, Trend } from 'k6/metrics';

/**
 * Online Examination System — k6 Load & Concurrency Benchmark
 *
 * Exercises the critical Sanctum SPA stateful API lifecycle:
 *  1. CSRF handshake + isolated student registration / authentication
 *  2. Published exam discovery
 *  3. Concurrent attempt start + single-active-tab lease acquisition
 *  4. Repeated optimistic-concurrency answer save bursts (with base_revision)
 *  5. Idempotent submission (including double-submit race assertion) + result fetch
 *
 * Prerequisites on target environment:
 *  - Dedicated load-test or staging MySQL + Redis instance (never run against production).
 *  - Because POST /api/v1/auth/register is capped at 10 requests/hour/IP (`throttle:register`),
 *    high-VU runs from a single load generator IP should pre-seed `load-vu-1..N@oes.local`
 *    or set `AUTH_MODE=login` (default when `USER_EMAIL` or pre-seeded VU pool is used).
 *  - Run via:
 *      k6 run -e BASE_URL=http://127.0.0.1:8000 -e SPA_ORIGIN=http://localhost:4173 -e AUTH_MODE=login load/exam-load-test.js
 */

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:8000';
const SPA_ORIGIN = __ENV.SPA_ORIGIN || 'http://localhost:4173';
const AUTH_MODE = __ENV.AUTH_MODE || 'register';
const RUN_ID = __ENV.RUN_ID || String(Date.now());
const PASSWORD = __ENV.VU_PASS || 'StrongLoadPass123!';

const answerSaveDuration = new Trend('oes_answer_save_ms', true);
const submitDuration = new Trend('oes_submit_ms', true);
const workflowErrors = new Rate('oes_workflow_errors');

export const options = {
  scenarios: {
    candidate_exam_lifecycle: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '15s', target: 5 },
        { duration: '30s', target: 15 },
        { duration: '15s', target: 0 },
      ],
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
    oes_workflow_errors: ['rate<0.01'],
    oes_answer_save_ms: ['p(95)<350'],
    oes_submit_ms: ['p(95)<600'],
  },
};

function getXsrfToken() {
  const jar = http.cookieJar();
  const cookies = jar.cookiesForURL(BASE_URL);
  const raw = cookies['XSRF-TOKEN'] && cookies['XSRF-TOKEN'][0];
  return raw ? decodeURIComponent(raw) : '';
}

function apiHeaders(extra = {}) {
  const xsrf = getXsrfToken();
  return Object.assign(
    {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Origin: SPA_ORIGIN,
      Referer: `${SPA_ORIGIN}/`,
      ...(xsrf ? { 'X-XSRF-TOKEN': xsrf } : {}),
    },
    extra,
  );
}

export default function () {
  const email =
    AUTH_MODE === 'login'
      ? (__ENV.VU_EMAIL || `load-vu-${__VU}@oes.local`)
      : `load-${RUN_ID}-vu${__VU}-iter${__ITER}@oes.local`;

  group('1. CSRF + Candidate Authentication', () => {
    const csrfRes = http.get(`${BASE_URL}/sanctum/csrf-cookie`, {
      headers: { Origin: SPA_ORIGIN, Referer: `${SPA_ORIGIN}/` },
      tags: { endpoint: 'csrf_cookie' },
    });
    check(csrfRes, { 'csrf cookie 204/200': (r) => r.status === 204 || r.status === 200 });

    const authRes =
      AUTH_MODE === 'login'
        ? http.post(
            `${BASE_URL}/api/v1/auth/login`,
            JSON.stringify({ email, password: PASSWORD, remember: false }),
            { headers: apiHeaders(), tags: { endpoint: 'login' } },
          )
        : http.post(
            `${BASE_URL}/api/v1/auth/register`,
            JSON.stringify({
              name: `Load Candidate ${__VU}-${__ITER}`,
              email,
              password: PASSWORD,
              password_confirmation: PASSWORD,
            }),
            { headers: apiHeaders(), tags: { endpoint: 'register' } },
          );

    const ok = check(authRes, {
      'auth returns 200/201': (r) => r.status === 200 || r.status === 201,
    });
    if (!ok) {
      workflowErrors.add(1);
      return;
    }
  });

  let examId = null;
  group('2. Discover Published Exams', () => {
    const examsRes = http.get(`${BASE_URL}/api/v1/student/exams`, {
      headers: apiHeaders(),
      tags: { endpoint: 'student_exams' },
    });
    const ok = check(examsRes, {
      'exams list 200': (r) => r.status === 200,
    });
    if (!ok) {
      workflowErrors.add(1);
      return;
    }
    const payload = examsRes.json();
    const list = (payload && payload.data && payload.data.exams) || [];
    const available = list.find((e) => e.can_start !== false) || list[0];
    if (available) {
      examId = available.id;
    }
  });

  if (!examId) {
    sleep(1);
    return;
  }

  let attemptId = null;
  let leaseToken = '';
  let questions = [];

  group('3. Start Attempt & Acquire Lease', () => {
    const startRes = http.post(
      `${BASE_URL}/api/v1/student/exams/${examId}/attempts`,
      null,
      { headers: apiHeaders(), tags: { endpoint: 'attempt_start' } },
    );
    const ok = check(startRes, {
      'attempt started 201': (r) => r.status === 201,
    });
    if (!ok) {
      workflowErrors.add(1);
      return;
    }

    const startBody = startRes.json();
    const attempt = startBody && startBody.data && startBody.data.attempt;
    attemptId = attempt && attempt.id;
    questions = (attempt && attempt.questions) || [];
    leaseToken = (attempt && attempt.lease_token) || '';

    if (!leaseToken && attemptId) {
      const leaseRes = http.post(
        `${BASE_URL}/api/v1/student/attempts/${attemptId}/lease`,
        JSON.stringify({ takeover: false }),
        { headers: apiHeaders(), tags: { endpoint: 'attempt_lease' } },
      );
      check(leaseRes, { 'lease acquired 200': (r) => r.status === 200 });
      const leaseBody = leaseRes.json();
      leaseToken = (leaseBody && leaseBody.data && leaseBody.data.lease_token) || '';
    }
  });

  if (!attemptId || questions.length === 0) {
    return;
  }

  group('4. Answer Persistence Burst', () => {
    const letters = ['A', 'B', 'C', 'D'];
    const limit = Math.min(questions.length, 4);
    for (let i = 0; i < limit; i++) {
      const q = questions[i];
      const saveRes = http.put(
        `${BASE_URL}/api/v1/student/attempts/${attemptId}/answers/${q.id}`,
        JSON.stringify({
          selected_option: letters[i % letters.length],
          base_revision: q.revision ?? 0,
        }),
        {
          headers: apiHeaders({ 'X-Attempt-Lease': leaseToken }),
          tags: { endpoint: 'answer_save' },
        },
      );
      answerSaveDuration.add(saveRes.timings.duration);
      const ok = check(saveRes, {
        'answer saved 200': (r) => r.status === 200,
      });
      if (!ok) {
        workflowErrors.add(1);
      }
      sleep(0.15);
    }
  });

  let resultId = null;
  group('5. Idempotent Submit & Double-Submit Verification', () => {
    const submitRes = http.post(
      `${BASE_URL}/api/v1/student/attempts/${attemptId}/submit`,
      JSON.stringify({ trigger: 'manual' }),
      {
        headers: apiHeaders({ 'X-Attempt-Lease': leaseToken }),
        tags: { endpoint: 'exam_submit' },
      },
    );
    submitDuration.add(submitRes.timings.duration);
    const ok = check(submitRes, {
      'first submit 200': (r) => r.status === 200,
    });
    if (!ok) {
      workflowErrors.add(1);
      return;
    }
    const body = submitRes.json();
    resultId = body && body.data && body.data.result && body.data.result.id;

    // Repeated submit must behave idempotently or return clean 200/409 without 5xx
    const repeatRes = http.post(
      `${BASE_URL}/api/v1/student/attempts/${attemptId}/submit`,
      JSON.stringify({ trigger: 'manual' }),
      {
        headers: apiHeaders({ 'X-Attempt-Lease': leaseToken }),
        tags: { endpoint: 'exam_submit_idempotent' },
      },
    );
    check(repeatRes, {
      'repeat submit produces no 5xx': (r) => r.status < 500,
    });
  });

  if (resultId) {
    group('6. Fetch Evaluated Result', () => {
      const res = http.get(`${BASE_URL}/api/v1/student/results/${resultId}`, {
        headers: apiHeaders(),
        tags: { endpoint: 'result_show' },
      });
      check(res, {
        'result readable or withheld cleanly (200/403)': (r) => r.status === 200 || r.status === 403,
      });
    });
  }

  workflowErrors.add(0);
  sleep(0.5);
}
