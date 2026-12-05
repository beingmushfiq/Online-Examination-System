import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test.describe('Phase 4 Student Portal & Examination Workflows', () => {
  test('E2E-006, E2E-007, E2E-008, E2E-010, E2E-012, E2E-013: Catalogue, Exam Runner, Reload Recovery, Submit, Result & Max Attempts', async ({
    page,
  }) => {
    test.setTimeout(60_000)
    const email = `candidate-${Date.now()}@oes.local`
    const examTitle = 'CSE-301 Software Engineering & Systems Midterm'

    // Fresh student registration ensures clean 0/2 quota and clean dashboard metrics
    await page.goto('/register')
    await page.getByLabel('Full name').fill('Nadia Chowdhury')
    await page.getByLabel('Email address').fill(email)
    await page.getByLabel('Password', { exact: false }).first().fill('StrongCandidate123')
    await page.getByLabel('Confirm password').fill('StrongCandidate123')
    await page.getByRole('button', { name: 'Create student account' }).click()
    await expect(page).toHaveURL(/\/student$/)

    // Navigate to Examination Catalogue (E2E-006)
    await page.getByRole('link', { name: 'Examinations' }).click()
    await expect(page).toHaveURL(/\/student\/exams$/)
    await expect(page.getByText(examTitle)).toBeVisible()

    // Open Pre-Exam Briefing & Begin Attempt #1
    await page.locator('.rounded-lg', { hasText: examTitle }).first().getByRole('link', { name: /Instructions & Start/i }).click()
    await expect(page.getByRole('heading', { name: examTitle })).toBeVisible()
    await page.getByRole('checkbox').click()
    await page.getByRole('button', { name: 'Begin Examination' }).click()

    // Attempt Runner loads with countdown and first question (E2E-007)
    await expect(page).toHaveURL(/\/student\/attempts\/[0-9A-HJKMNP-TV-Z]+$/)
    await expect(page.getByLabel('Remaining time')).toBeVisible()
    await expect(page.getByText('Question 1 of 6')).toBeVisible()

    // Select first answer, verify Saved state, then reload browser (E2E-008 refresh recovery)
    const firstRadio = page.getByRole('radio').first()
    const selectedLabel = (await firstRadio.textContent()) ?? ''
    await firstRadio.click()
    await expect(page.getByText(/Saved/)).toBeVisible()

    // Flag Q1 and jump to Q2 via Next
    await page.getByRole('button', { name: /Flag for review/i }).click()
    await page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByText('Question 2 of 6')).toBeVisible()

    // Full reload recovers in-progress session & saved selection
    await page.reload()
    await expect(page.getByText('Question 1 of 6')).toBeVisible()
    await expect(page.getByRole('radio').first()).toBeChecked()
    if (selectedLabel) {
      await expect(page.getByText('1/6 answered')).toBeVisible()
    }

    // Check runner accessibility before submitting
    const runnerA11y = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(runnerA11y.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([])

    // Manual Submit (E2E-010)
    await page.getByRole('button', { name: 'Submit' }).click()
    await expect(page.getByRole('dialog', { name: 'Submit Examination' })).toBeVisible()
    await page.getByRole('button', { name: 'Confirm Final Submit' }).click()

    // Result detail shows immediate score while withholding answer keys per seeded policy
    await expect(page).toHaveURL(/\/student\/results\/[0-9A-HJKMNP-TV-Z]+$/)
    await expect(page.getByText('Question Breakdown')).toBeVisible()
    await expect(page.getByText('Answer keys withheld by exam policy')).toBeVisible()

    // E2E-012: Attempt history reflects attempt #1
    await page.getByRole('link', { name: 'Results & History' }).click()
    await expect(page).toHaveURL(/\/student\/results$/)
    await expect(page.getByText(examTitle)).toBeVisible()

    // E2E-013: Take Attempt #2 and verify max_attempts=2 enforcement blocks Attempt #3
    await page.getByRole('link', { name: 'Examinations' }).click()
    await page.locator('.rounded-lg', { hasText: examTitle }).first().getByRole('link', { name: /Instructions & Start/i }).click()
    await page.getByRole('checkbox').click()
    await page.getByRole('button', { name: 'Begin Examination' }).click()
    await expect(page).toHaveURL(/\/student\/attempts\/[0-9A-HJKMNP-TV-Z]+$/)
    await page.getByRole('button', { name: 'Submit' }).click()
    await page.getByRole('button', { name: 'Confirm Final Submit' }).click()
    await expect(page).toHaveURL(/\/student\/results\/[0-9A-HJKMNP-TV-Z]+$/)

    // Returning to exam briefing now confirms quota exhaustion
    await page.getByRole('link', { name: 'Examinations' }).click()
    await page.locator('.rounded-lg', { hasText: examTitle }).first().getByRole('link', { name: /Instructions & Start/i }).click()
    await expect(page.getByText('You have used all permitted attempts for this examination.')).toBeVisible()

    // axe-core WCAG 2.2 AA scans on Student Portal & Account Security screens (Light & Dark)
    for (const route of ['/student', '/student/exams', '/student/results', '/student/notifications', '/account/security']) {
      await page.goto(route)
      await page.waitForLoadState('networkidle')
      const a11y = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      const blocking = a11y.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
      expect(blocking, `A11y violations on ${route}: ${JSON.stringify(blocking)}`).toEqual([])
    }

    // Verify Account & Security keeps Student Portal navigation and 3-way theme selector works
    await expect(page.getByRole('link', { name: 'Overview' })).toBeVisible()

    // Switch Student Portal to Dark Theme and verify WCAG 2.2 AA contrast on core views
    await page.getByRole('button', { name: /switch to dark theme/i }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    for (const route of ['/student', '/student/exams', '/student/results', '/account/security']) {
      await page.goto(route)
      await page.waitForLoadState('networkidle')
      const darkA11y = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      const darkBlocking = darkA11y.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
      expect(darkBlocking, `Dark A11y violations on ${route}: ${JSON.stringify(darkBlocking)}`).toEqual([])
    }

    // Verify mobile Radix navigation drawer opens & closes via Escape at 390px viewport
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Open navigation menu' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).not.toBeVisible()
  })
})
