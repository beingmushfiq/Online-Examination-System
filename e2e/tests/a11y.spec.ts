import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const publicPages = ['/', '/login', '/register']

test.describe('Phase 1, 7 & UI Polish Accessibility & Interaction Suite (WCAG 2.2 AA)', () => {
  for (const path of publicPages) {
    test(`axe-core reports zero critical/serious violations, clean console & zero horizontal overflow on ${path} (light & dark)`, async ({
      page,
    }) => {
      const consoleErrors: string[] = []
      const pageErrors: string[] = []

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          const text = msg.text()
          // Expected unauthenticated probe /api/v1/me returns 401 when guest visits public routes
          if (!text.includes('status of 401')) {
            consoleErrors.push(text)
          }
        }
      })
      page.on('pageerror', (err) => pageErrors.push(String(err)))

      await page.goto(path)
      await page.waitForLoadState('networkidle')

      // Desktop Light WCAG 2.2 AA scan
      const lightResults = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()

      const lightBlocking = lightResults.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      )
      expect(lightBlocking, `Light mode violations on ${path}: ${JSON.stringify(lightBlocking, null, 2)}`).toEqual([])

      // Verify zero desktop horizontal overflow
      const desktopOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      )
      expect(desktopOverflow, `Desktop horizontal overflow on ${path}`).toBe(false)

      // Toggle Dark Theme via user-controlled ThemeToggle button and re-verify WCAG 2.2 AA + meta tag
      const toggle = page.getByRole('button', { name: /switch to dark theme/i })
      await toggle.click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#11151C')
      // Wait for 420ms radial View Transition + button CSS transitions to settle before contrast scan
      await page.waitForTimeout(500)

      const darkResults = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()

      const darkBlocking = darkResults.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      )
      expect(darkBlocking, `Dark mode violations on ${path}: ${JSON.stringify(darkBlocking, null, 2)}`).toEqual([])

      // Mobile viewport responsiveness check (390x844) + zero horizontal overflow
      await page.setViewportSize({ width: 390, height: 844 })
      const mobileOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      )
      expect(mobileOverflow, `Mobile 390px horizontal overflow on ${path}`).toBe(false)

      // Reload confirms persisted dark theme preference in localStorage
      await page.reload()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

      expect(pageErrors, `Uncaught page errors on ${path}`).toEqual([])
      expect(consoleErrors, `Console errors on ${path}`).toEqual([])
    })
  }

  test('Landing Page workspace preview switcher and reduced-motion accessibility work cleanly', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    await expect(page.getByText('Student Portal & Timed Examination Runner')).toBeVisible()
    await expect(page).toHaveTitle(/Online Examination System/)
    await page.getByRole('tab', { name: 'Admin Studio' }).click()
    await expect(page.getByText('Admin Studio & Operations Console')).toBeVisible()

    // Check head favicons, manifest & description meta tags
    await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute('href', '/favicon.svg')
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/site.webmanifest')
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /server-authoritative/i)

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([])
  })
})
