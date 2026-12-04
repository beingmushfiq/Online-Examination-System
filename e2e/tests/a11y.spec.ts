import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const publicPages = ['/', '/login', '/register']

test.describe('Phase 1 Accessibility Baseline (WCAG 2.2 AA)', () => {
  for (const path of publicPages) {
    test(`axe-core reports zero critical or serious violations on ${path}`, async ({ page }) => {
      await page.goto(path)
      await page.waitForLoadState('networkidle')

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()

      const blocking = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      )

      expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([])
    })
  }
})
