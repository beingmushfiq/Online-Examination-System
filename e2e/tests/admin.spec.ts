import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { BrowserContext, Page } from '@playwright/test'
import * as OTPAuth from 'otpauth'

const E2E_ADMIN_TOTP_SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP'
const API_BASE = 'http://localhost:8000'
const SPA_ORIGIN = 'http://localhost:4173'

function generateAdminTotp(offsetSeconds = 0): string {
  const totp = new OTPAuth.TOTP({
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(E2E_ADMIN_TOTP_SECRET),
  })
  return totp.generate({ timestamp: Date.now() + offsetSeconds * 1000 })
}

async function ensureSafeTotpWindow(): Promise<void> {
  const rem = 30_000 - (Date.now() % 30_000)
  if (rem < 4_000) {
    await new Promise((resolve) => setTimeout(resolve, rem + 250))
  }
}

async function loginAsAdmin(page: Page) {
  await ensureSafeTotpWindow()
  await page.goto('/login')
  await page.getByLabel('Email address').fill('admin@oes.local')
  await page.getByLabel('Password').fill('AdminPass123!')
  await page.getByRole('button', { name: 'Sign in' }).click()

  await expect(page).toHaveURL(/\/mfa-challenge$/)
  // Use previous 30s slot (window -1) so auth.spec.ts (window 0) and sudo (window +1) never collide on replay cache.
  await page.getByLabel('Authenticator code').fill(generateAdminTotp(-30))
  await page.getByRole('button', { name: 'Verify and continue' }).click()
  await expect(page).toHaveURL(/\/admin$/)
}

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

test.describe('Phase 3 Admin Studio & Historical Consistency Workflows', () => {
  test('E2E-004, E2E-005, E2E-011, E2E-014: Question Bank, 5-Step Exam Builder, Sudo Result Release & Snapshot Immutability', async ({
    page,
    browser,
  }) => {
    test.setTimeout(120_000)
    const uniqueSuffix = Date.now()
    const categoryName = `Algorithms ${uniqueSuffix}`
    const originalPrompt = `What is the worst-case time complexity of binary search (${uniqueSuffix})?`
    const updatedPrompt = `MODIFIED BANK QUESTION PROMPT AFTER ATTEMPT (${uniqueSuffix})`
    const examTitle = `Algorithms Quiz ${uniqueSuffix}`

    await loginAsAdmin(page)

    // E2E-004: Manage Categories + Question CRUD + Archive/Restore
    await page.getByRole('link', { name: 'Question Bank' }).click()
    await expect(page).toHaveURL(/\/admin\/questions$/)

    await page.getByRole('button', { name: 'Manage Categories' }).click()
    await page.getByLabel(/New Category Name/i).fill(categoryName)
    await page.getByRole('button', { name: 'Add Category' }).click()
    await expect(page.getByText(categoryName)).toBeVisible()
    await page.getByRole('button', { name: 'Close dialog' }).click()

    await page.getByRole('button', { name: 'New Question' }).click()
    await page.getByRole('dialog').getByLabel(/^Category/i).click()
    await page.getByRole('option', { name: categoryName }).click()
    await page.getByLabel(/Question Prompt/i).fill(originalPrompt)
    await page.getByLabel(/^Option A/i).fill('O(log n)')
    await page.getByLabel(/^Option B/i).fill('O(n)')
    await page.getByLabel(/^Option C/i).fill('O(1)')
    await page.getByLabel(/^Option D/i).fill('O(n log n)')
    await page.getByRole('button', { name: 'Create Question' }).click()

    await expect(page.getByText(originalPrompt)).toBeVisible()

    // Archive and immediately Restore question
    const row = page.locator('tr', { hasText: originalPrompt })
    await row.getByRole('button', { name: 'Archive question' }).click()
    await expect(row.getByText('archived')).toBeVisible()
    await row.getByRole('button', { name: 'Restore question' }).click()
    await expect(row.getByText('active')).toBeVisible()

    // E2E-005: 5-Step Exam Builder & Publish with Manual Release Policy
    await page.getByRole('link', { name: 'Examinations' }).click()
    await expect(page).toHaveURL(/\/admin\/exams$/)
    await page.getByRole('link', { name: 'New Examination' }).click()
    await expect(page).toHaveURL(/\/admin\/exams\/new$/)

    // Step 1
    await page.getByLabel(/Examination Title/i).fill(examTitle)
    await page.getByRole('button', { name: 'Next Step' }).click()

    // Step 2: filter/search for our question & add
    await page.getByLabel('Search bank questions').fill(String(uniqueSuffix))
    const questionLi = page.locator('li', { hasText: originalPrompt })
    await expect(questionLi).toBeVisible()
    await questionLi.getByRole('button', { name: 'Add' }).click()
    await page.getByRole('button', { name: 'Next Step' }).click()

    // Step 3: marks
    await expect(page.getByText(/Computed Total: 2 marks/i)).toBeVisible()
    await page.getByRole('button', { name: 'Next Step' }).click()

    // Step 4: Manual result release policy
    await page.getByLabel('Result Release Policy').click()
    await page.getByRole('option', { name: 'Manual instructor release' }).click()
    await page.getByRole('button', { name: 'Next Step' }).click()

    // Step 5: Publish
    await expect(page.getByRole('button', { name: 'Publish Examination' })).toBeEnabled()
    await page.getByRole('button', { name: 'Publish Examination' }).click()

    await expect(page).toHaveURL(/\/admin\/exams$/)
    await expect(page.getByText(examTitle)).toBeVisible()

    // Have a real student take and submit this published exam in an isolated browser context
    const studentCtx = await browser.newContext()
    await studentCtx.request.get(`${API_BASE}/sanctum/csrf-cookie`, {
      headers: { Origin: SPA_ORIGIN, Referer: `${SPA_ORIGIN}/` },
    })
    const loginRes = await studentCtx.request.post(`${API_BASE}/api/v1/auth/login`, {
      headers: await xsrfHeaders(studentCtx),
      data: { email: 'student@oes.local', password: 'StudentPass123!' },
    })
    expect(loginRes.ok()).toBeTruthy()

    const catalogRes = await studentCtx.request.get(`${API_BASE}/api/v1/student/exams`, {
      headers: await xsrfHeaders(studentCtx),
    })
    const catalogJson = (await catalogRes.json()) as {
      data: { exams: Array<{ id: string; current_version?: { title: string }; title?: string }> }
    }
    const targetExam = catalogJson.data.exams.find(
      (ex) => (ex.current_version?.title ?? ex.title) === examTitle,
    )
    expect(targetExam).toBeDefined()

    const startRes = await studentCtx.request.post(
      `${API_BASE}/api/v1/student/exams/${targetExam!.id}/attempts`,
      { headers: await xsrfHeaders(studentCtx) },
    )
    expect(startRes.status()).toBe(201)
    const startJson = (await startRes.json()) as {
      data: {
        attempt: {
          id: string
          lease_token: string | null
          questions: Array<{ id: string }>
        }
      }
    }

    const attemptId = startJson.data.attempt.id
    const leaseToken = startJson.data.attempt.lease_token ?? ''
    const qId = startJson.data.attempt.questions[0]!.id
    const baseHeaders = await xsrfHeaders(studentCtx)

    const saveAnsRes = await studentCtx.request.put(
      `${API_BASE}/api/v1/student/attempts/${attemptId}/answers/${qId}`,
      {
        headers: { ...baseHeaders, 'X-Attempt-Lease': leaseToken },
        data: { selected_option: 'A', base_revision: 0 },
      },
    )
    expect(saveAnsRes.ok()).toBeTruthy()

    const submitRes = await studentCtx.request.post(
      `${API_BASE}/api/v1/student/attempts/${attemptId}/submit`,
      { headers: { ...baseHeaders, 'X-Attempt-Lease': leaseToken } },
    )
    expect(submitRes.ok()).toBeTruthy()
    await studentCtx.close()

    // E2E-011: Admin Results filtering, inspection & Sudo-protected Release
    await page.getByRole('link', { name: 'Results' }).click()
    await expect(page).toHaveURL(/\/admin\/results$/)

    await page.getByLabel('Search student results').fill('Amina Rahman')
    const resultRow = page.locator('tr', { hasText: examTitle }).first()
    await expect(resultRow).toBeVisible()
    await expect(resultRow.getByText('pending release')).toBeVisible()

    await resultRow.getByRole('button', { name: 'Release' }).click()
    await page.getByLabel(/Governance Reason/i).fill('Moderated and approved')
    await page.getByRole('button', { name: 'Confirm Release' }).click()

    // SudoModal opens automatically on 403 SUDO_REQUIRED with TOTP required (window 0)
    await expect(page.getByText('Confirm your identity')).toBeVisible()
    await page.getByLabel(/^Password/i).fill('AdminPass123!')
    await page.getByLabel(/^Authenticator Code/i).fill(generateAdminTotp(0))
    await page.getByRole('button', { name: 'Confirm access' }).click()

    await expect(resultRow.getByText('released', { exact: true })).toBeVisible({ timeout: 10_000 })

    // E2E-014: Mutate the bank question prompt AFTER attempt & inspect historical snapshot
    await page.getByRole('link', { name: 'Question Bank' }).click()
    await page.getByLabel('Search questions').fill(String(uniqueSuffix))
    const editRow = page.locator('tr', { hasText: originalPrompt })
    await editRow.getByRole('button', { name: /Edit question/i }).click()
    await page.getByLabel(/Question Prompt/i).fill(updatedPrompt)
    await page.getByRole('button', { name: 'Save Changes' }).click()
    await expect(page.getByText(updatedPrompt)).toBeVisible()

    // Verify historical attempt breakdown preserves the original prompt verbatim
    await page.getByRole('link', { name: 'Results' }).click()
    const historyRow = page.locator('tr', { hasText: examTitle }).first()
    await historyRow.getByRole('button', { name: 'Inspect' }).click()
    await expect(page.getByText('Attempt Evaluation Breakdown')).toBeVisible()
    await expect(page.getByText(originalPrompt)).toBeVisible()
    await page.getByRole('button', { name: 'Close dialog' }).click()

    // Phase 6: Question Bank CSV Dry-Run + Commit Import, Exam Item Analytics & Operations Console
    await page.getByRole('link', { name: 'Question Bank' }).click()
    await page.getByRole('button', { name: 'Import CSV' }).click()
    await page.getByRole('button', { name: 'Load Sample CSV' }).click()
    await page.getByRole('button', { name: 'Validate (Dry Run)' }).click()
    await expect(page.getByText('Valid: 1')).toBeVisible()
    await page.getByRole('button', { name: 'Commit Import' }).click()
    await expect(
      page.getByRole('cell', { name: /Which HTTP method is idempotent for full resource updates/i }),
    ).toBeVisible()

    // Exam Analytics for our newly submitted exam
    await page.getByRole('link', { name: 'Examinations' }).click()
    const analyticsRow = page.locator('tr', { hasText: examTitle }).first()
    await analyticsRow.getByRole('button', { name: 'Analytics' }).click()
    await expect(page.getByRole('heading', { name: new RegExp(`${examTitle} — Analytics`) })).toBeVisible()
    await expect(page.getByText('Item-Level Psychometric Breakdown')).toBeVisible()

    // Operations Monitor & Sweep (sudo already active from step above)
    await page.getByRole('link', { name: 'Operations' }).click()
    await expect(page.getByText('MySQL Healthy')).toBeVisible()
    await page.getByRole('button', { name: 'Run Sweep' }).click()
    await expect(page.getByText(/Reconciled \d+ overdue attempt/i).first()).toBeVisible()

    // Phase 9: Verify Active/Historical Attempts tab & Student Profile Drawer
    await page.getByRole('link', { name: 'Results' }).click()
    await page.getByRole('tab', { name: 'Examination Attempts' }).click()
    await expect(page.getByText('No matching attempts').or(page.getByText(examTitle))).toBeVisible()

    await page.getByRole('link', { name: 'Students & Admins' }).click()
    await expect(page).toHaveURL(/\/admin\/users$/)
    const studentRow = page.locator('tr', { hasText: 'student@oes.local' }).first()
    await studentRow.getByRole('button', { name: 'Profile' }).click()
    await expect(page.getByText('Student Profile & History')).toBeVisible()
    await expect(page.getByText('Recent Examination Results')).toBeVisible()
    await page.getByRole('button', { name: 'Close dialog' }).click()

    // Check Students & Admins + Audit Logs + Operations render cleanly with zero critical a11y issues (Light & Dark)
    for (const route of ['/admin', '/admin/questions', '/admin/exams', '/admin/results', '/admin/users', '/admin/audit-logs', '/admin/ops']) {
      await page.goto(route)
      await page.waitForLoadState('networkidle')
      const a11y = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      const blocking = a11y.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
      expect(blocking, `A11y violations on ${route}: ${JSON.stringify(blocking)}`).toEqual([])
    }

    // Switch Admin Studio to Dark Theme and verify WCAG 2.2 AA across high-density views
    await page.getByRole('button', { name: /switch to dark theme/i }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    for (const route of ['/admin', '/admin/questions', '/admin/ops']) {
      await page.goto(route)
      await page.waitForLoadState('networkidle')
      const darkA11y = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      const darkBlocking = darkA11y.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
      expect(darkBlocking, `Dark A11y violations on ${route}: ${JSON.stringify(darkBlocking)}`).toEqual([])
    }
  })
})
