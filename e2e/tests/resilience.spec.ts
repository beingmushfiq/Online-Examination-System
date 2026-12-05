import { expect, test } from '@playwright/test'
import type { BrowserContext } from '@playwright/test'

const API_BASE = 'http://localhost:8000'
const SPA_ORIGIN = 'http://localhost:4173'

async function xsrfHeaders(context: BrowserContext): Promise<Record<string, string>> {
  const cookies = await context.cookies(API_BASE)
  const xsrf = cookies.find((c) => c.name === 'XSRF-TOKEN')
  return {
    Accept: 'application/json',
    Origin: SPA_ORIGIN,
    Referer: `${SPA_ORIGIN}/`,
    ...(xsrf ? { 'X-XSRF-TOKEN': decodeURIComponent(xsrf.value) } : {}),
  }
}

test.describe('Phase 5 Exam Engine Hardening & Resilience Workflows', () => {
  test('E2E-009 + Multi-Tab + Offline Queue: Auto-Submit Timer Expiry, Offline Sync on Reconnect & BroadcastChannel Takeover', async ({
    page,
    browser,
  }) => {
    // 1. Offline pending answer queue + reconnect sync + multi-tab takeover on the 30-min seeded exam
    const studentEmail = `resilience-${Date.now()}@oes.local`
    const seededExamTitle = 'CSE-301 Software Engineering & Systems Midterm'

    await page.goto('/register')
    await page.getByLabel('Full name').fill('Tariq Hasan')
    await page.getByLabel('Email address').fill(studentEmail)
    await page.getByLabel('Password', { exact: false }).first().fill('StrongResilience123')
    await page.getByLabel('Confirm password').fill('StrongResilience123')
    await page.getByRole('button', { name: 'Create student account' }).click()
    await expect(page).toHaveURL(/\/student$/)

    await page.getByRole('link', { name: 'Examinations' }).click()
    await page.locator('.rounded-lg', { hasText: seededExamTitle }).first().getByRole('link', { name: /Instructions & Start/i }).click()
    await page.getByRole('checkbox').click()
    await page.getByRole('button', { name: 'Begin Examination' }).click()

    await expect(page).toHaveURL(/\/student\/attempts\/[0-9A-HJKMNP-TV-Z]+$/)
    const attemptUrl = page.url()
    await expect(page.getByText('Question 1 of 6')).toBeVisible()

    // Go offline, select Q1 answer, verify local queue banner, reconnect, and verify reload persistence
    await page.context().setOffline(true)
    await expect(page.getByText(/Connection interrupted — working offline/i)).toBeVisible()

    await page.getByRole('radio').first().click()
    await expect(page.getByText(/1 queued offline/i)).toBeVisible()

    await page.context().setOffline(false)
    await expect(page.getByText(/· Saved/)).toBeVisible({ timeout: 10_000 })

    await page.reload()
    await expect(page.getByRole('radio').first()).toBeChecked()
    await expect(page.getByText('1/6 answered')).toBeVisible()

    // Open a second tab in the same browser context -> triggers lease conflict -> Take Over immediately locks Tab 1 via BroadcastChannel
    const secondTab = await page.context().newPage()
    await secondTab.goto(attemptUrl)
    await expect(secondTab.getByText('Active session open in another window')).toBeVisible()
    await secondTab.getByRole('button', { name: 'Take Over Session' }).click()
    await expect(secondTab.getByText('Active session open in another window')).toBeHidden()

    await expect(page.getByText('Active session open in another window')).toBeVisible({ timeout: 5_000 })

    // Submit cleanly from second tab and close second tab
    await secondTab.getByRole('button', { name: 'Submit' }).click()
    await secondTab.getByRole('button', { name: 'Confirm Final Submit' }).click()
    await expect(secondTab).toHaveURL(/\/student\/results\/[0-9A-HJKMNP-TV-Z]+$/)
    await secondTab.close()

    // 2. E2E-009: Real server hard-cutoff timer expiry auto-submission (14s live countdown)
    const adminCtx = await browser.newContext()
    await adminCtx.request.get(`${API_BASE}/sanctum/csrf-cookie`, {
      headers: { Origin: SPA_ORIGIN, Referer: `${SPA_ORIGIN}/` },
    })
    const adminLogin = await adminCtx.request.post(`${API_BASE}/api/v1/auth/login`, {
      headers: await xsrfHeaders(adminCtx),
      data: { email: 'admin@oes.local', password: 'AdminPass123!' },
    })
    expect(adminLogin.ok()).toBeTruthy()

    const mfaRes = await adminCtx.request.post(`${API_BASE}/api/v1/auth/mfa/challenge`, {
      headers: await xsrfHeaders(adminCtx),
      data: { recovery_code: 'E2E01-REC01' },
    })
    expect(mfaRes.ok()).toBeTruthy()

    const qRes = await adminCtx.request.get(`${API_BASE}/api/v1/admin/questions?status=active`, {
      headers: await xsrfHeaders(adminCtx),
    })
    expect(qRes.ok(), `Expected 200 on /admin/questions, got ${qRes.status()}`).toBeTruthy()
    const qJson = (await qRes.json()) as { data: { questions: Array<{ id: string }> } }
    const questionId = qJson.data.questions[0]!.id

    const nowMs = Date.now()
    const timerExamTitle = `Timed Auto-Submit ${nowMs}`
    const createExamRes = await adminCtx.request.post(`${API_BASE}/api/v1/admin/exams`, {
      headers: await xsrfHeaders(adminCtx),
      data: {
        title: timerExamTitle,
        duration_minutes: 5,
        available_from: new Date(nowMs - 60_000).toISOString(),
        available_until: new Date(nowMs + 14_000).toISOString(),
        hard_cutoff: true,
        max_attempts: 1,
        result_release_policy: 'immediate',
        show_score_after_submission: true,
        questions: [{ question_public_id: questionId, marks: 1 }],
      },
    })
    expect(createExamRes.status()).toBe(201)
    const createdExam = (await createExamRes.json()) as { data: { exam: { id: string } } }

    const pubRes = await adminCtx.request.post(
      `${API_BASE}/api/v1/admin/exams/${createdExam.data.exam.id}/publish`,
      { headers: await xsrfHeaders(adminCtx) },
    )
    expect(pubRes.ok()).toBeTruthy()
    await adminCtx.close()

    // Student opens the short-cutoff exam, answers Q1, and waits for natural 00:00 auto-submission
    await page.goto('/student/exams')
    await page.locator('.rounded-lg', { hasText: timerExamTitle }).first().getByRole('link', { name: /Instructions & Start/i }).click()
    await page.getByRole('checkbox').click()
    await page.getByRole('button', { name: 'Begin Examination' }).click()

    await expect(page).toHaveURL(/\/student\/attempts\/[0-9A-HJKMNP-TV-Z]+$/)
    await expect(page.getByText('Question 1 of 1')).toBeVisible()
    await page.getByRole('radio').first().click()
    await expect(page.getByText(/· Saved/)).toBeVisible()

    // Countdown hits 00:00 cleanly within ~14s -> auto-submits via client_timer -> redirects to Result
    await expect(page).toHaveURL(/\/student\/results\/[0-9A-HJKMNP-TV-Z]+$/, { timeout: 22_000 })
    await expect(page.getByText('Question Breakdown')).toBeVisible()
  })
})
