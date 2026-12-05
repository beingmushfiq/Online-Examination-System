import { z } from 'zod'

const strongPasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters.')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter.')
  .regex(/[0-9]/, 'Password must include at least one number.')

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
    email: z.string().trim().email('Please enter a valid email address.').max(255),
    student_id: z.string().trim().max(40, 'Student ID cannot exceed 40 characters.').optional(),
    phone: z.string().trim().max(32, 'Phone number cannot exceed 32 characters.').optional(),
    department: z.string().trim().max(120, 'Department cannot exceed 120 characters.').optional(),
    batch: z.string().trim().max(60, 'Batch cannot exceed 60 characters.').optional(),
    password: strongPasswordSchema,
    password_confirmation: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.password_confirmation, {
    path: ['password_confirmation'],
    message: 'Passwords do not match.',
  })

export type RegisterFormValues = z.infer<typeof registerSchema>

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
  remember: z.boolean().optional(),
})

export type LoginFormValues = z.infer<typeof loginSchema>

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
})

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1, 'Reset token is required.'),
    email: z.string().trim().email('Please enter a valid email address.'),
    password: strongPasswordSchema,
    password_confirmation: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.password_confirmation, {
    path: ['password_confirmation'],
    message: 'Passwords do not match.',
  })

export const totpCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator app.'),
})

export const recoveryCodeSchema = z.object({
  recovery_code: z
    .string()
    .trim()
    .min(6, 'Enter a valid recovery code.'),
})

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
  phone: z.string().trim().max(32, 'Phone number cannot exceed 32 characters.').optional(),
  department: z.string().trim().max(120, 'Department cannot exceed 120 characters.').optional(),
  batch: z.string().trim().max(60, 'Batch cannot exceed 60 characters.').optional(),
})

export const updatePasswordSchema = z
  .object({
    current_password: z.string().min(1, 'Current password is required.'),
    password: strongPasswordSchema,
    password_confirmation: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.password === data.password_confirmation, {
    path: ['password_confirmation'],
    message: 'Passwords do not match.',
  })

export const sudoSchema = z.object({
  password: z.string().min(1, 'Password is required.'),
  totp_code: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /^\d{6}$/.test(v), 'Enter a valid 6-digit authenticator code.'),
})
