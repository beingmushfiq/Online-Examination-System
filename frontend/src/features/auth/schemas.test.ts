import { describe, expect, it } from 'vitest'
import { loginSchema, registerSchema, totpCodeSchema } from './schemas'

describe('auth Zod validation schemas', () => {
  it('accepts valid registration and rejects weak or mismatched passwords', () => {
    const valid = registerSchema.safeParse({
      name: 'Noorjahan Khatun',
      email: 'noor@example.com',
      password: 'ValidPassword1',
      password_confirmation: 'ValidPassword1',
    })
    expect(valid.success).toBe(true)

    const weak = registerSchema.safeParse({
      name: 'Noorjahan Khatun',
      email: 'noor@example.com',
      password: 'alllowercasepassword',
      password_confirmation: 'alllowercasepassword',
    })
    expect(weak.success).toBe(false)

    const mismatch = registerSchema.safeParse({
      name: 'Noorjahan Khatun',
      email: 'noor@example.com',
      password: 'ValidPassword1',
      password_confirmation: 'Different123',
    })
    expect(mismatch.success).toBe(false)
  })

  it('validates login email and 6-digit TOTP codes', () => {
    expect(loginSchema.safeParse({ email: 'bad', password: 'x' }).success).toBe(false)
    expect(totpCodeSchema.safeParse({ code: '123456' }).success).toBe(true)
    expect(totpCodeSchema.safeParse({ code: '12345' }).success).toBe(false)
    expect(totpCodeSchema.safeParse({ code: 'abcdef' }).success).toBe(false)
  })
})
