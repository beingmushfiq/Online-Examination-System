<?php

return [
    'frontend_url' => rtrim((string) env('FRONTEND_URL', 'http://localhost:5173'), '/'),

    'display_timezone' => (string) env('OES_DISPLAY_TIMEZONE', 'Asia/Dhaka'),

    'email_verification_required' => (bool) env('OES_EMAIL_VERIFICATION', false),

    'admin_mfa_required' => (bool) env('OES_ADMIN_MFA_REQUIRED', false),

    'mfa_issuer' => (string) env('OES_MFA_ISSUER', (string) env('APP_NAME', 'Online Examination System')),

    'sudo_ttl_minutes' => max(1, (int) env('OES_SUDO_TTL_MINUTES', 15)),

    'password' => [
        'min_length' => max(10, (int) env('OES_PASSWORD_MIN_LENGTH', 10)),
        'check_uncompromised' => (bool) env('OES_PASSWORD_CHECK_UNCOMPROMISED', false),
    ],

    'login_lockout' => [
        'enabled' => (bool) env('OES_LOGIN_RATE_LIMIT_ENABLED', env('APP_ENV', 'production') !== 'local'),
        'max_attempts_per_window' => 5,
        'progressive_lockout_seconds' => [
            5 => 60,
            8 => 300,
            11 => 900,
        ],
    ],
];
