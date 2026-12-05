import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const publicPages = ['/', '/login', '/register']

test.describe('Phase 1 & Phase 7 Accessibility Baseline (WCAG 2.2 AA — Light & Dark)', () => {
  for (const path of publicPages) {
    test(`axe-core reports zero critical or serious violations on ${path} (light & dark)`, async ({ page }) => {
      await page.goto(path)
      await page.waitForLoadState('networkidle')

      const lightResults = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()

      const lightBlocking = lightResults.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      )
      expect(lightBlocking, `Light mode violations on ${path}: ${JSON.stringify(lightBlocking, null, 2)}`).toEqual([])

      // Toggle Dark Theme via user-controlled ThemeToggle button and re-verify WCAG 2.2 AA
      const toggle = page.getByRole('button', { name: /switch to dark theme/i })
      await toggle.click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      // Wait for Button transition-colors duration-150 to settle before computing contrast ratios
      await page.waitForTimeout(250)

      const darkResults = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()

      const darkBlocking = darkResults.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      )
      expect(darkBlocking, `Dark mode violations on ${path}: ${JSON.stringify(darkBlocking, null, 2)}`).toEqual([])

      // Reload confirms persisted dark theme preference in localStorage
      await page.reload()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    })
  }
})
