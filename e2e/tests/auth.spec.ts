import { expect, test } from '@playwright/test'
import * as OTPAuth from 'otpauth'

const E2E_ADMIN_TOTP_SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP'

test.describe('Phase 1 Authentication & Authorization Workflows', () => {
  test('E2E-001: Student registers and reaches Student Portal with active account', async ({ page }) => {
    const uniqueEmail = `student-${Date.now()}@oes.local`

    await page.goto('/register')
    await page.getByLabel('Full name').fill('Sumaiya Akter')
    await page.getByLabel('Email address').fill(uniqueEmail)
    await page.getByLabel('Password', { exact: false }).first().fill('StrongStudent123')
    await page.getByLabel('Confirm password').fill('StrongStudent123')
    await page.getByRole('button', { name: 'Create student account' }).click()

    await expect(page).toHaveURL(/\/student$/)
    await expect(page.getByRole('heading', { name: /Welcome, Sumaiya Akter/i })).toBeVisible()
    await expect(page.getByText('active', { exact: true })).toBeVisible()
  })

  test('E2E-002: Student logs in, recovers session on reload, and logs out cleanly', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Email address').fill('student@oes.local')
    await page.getByLabel('Password').fill('StudentPass123!')
    await page.getByRole('button', { name: 'Sign in' }).click()

    await expect(page).toHaveURL(/\/student$/)
    await expect(page.getByRole('heading', { name: /Welcome, Amina Rahman/i })).toBeVisible()

    // Session must persist across full page reload
    await page.reload()
    await expect(page.getByRole('heading', { name: /Welcome, Amina Rahman/i })).toBeVisible()

    // Sign out through account dropdown
    await page.getByRole('button', { name: /Amina Rahman/i }).click()
    await page.getByRole('menuitem', { name: /Sign out/i }).click()
    await expect(page).toHaveURL(/\/login$/)
  })

  test('E2E-003: Admin logs in with TOTP MFA challenge and reaches Admin Studio', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Email address').fill('admin@oes.local')
    await page.getByLabel('Password').fill('AdminPass123!')
    await page.getByRole('button', { name: 'Sign in' }).click()

    await expect(page).toHaveURL(/\/mfa-challenge$/)

    const totp = new OTPAuth.TOTP({
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(E2E_ADMIN_TOTP_SECRET),
    })

    // Use next 30s TOTP slot (window +1) so prior suite admin logins never collide on replay cache.
    await page.getByLabel('Authenticator code').fill(totp.generate({ timestamp: Date.now() + 30_000 }))
    await page.getByRole('button', { name: 'Verify and continue' }).click()

    await expect(page).toHaveURL(/\/admin$/)
    await expect(page.getByRole('heading', { name: 'Admin Studio' })).toBeVisible()
    await expect(page.getByText('Registered Students')).toBeVisible()
  })

  test('Authorization Guard: Student cannot access Admin Studio routes', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Email address').fill('student@oes.local')
    await page.getByLabel('Password').fill('StudentPass123!')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/student$/)

    await page.goto('/admin')
    await expect(page.getByRole('alert')).toContainText('Access Restricted')
  })
})
