<?php

$configuredOrigins = env('CORS_ALLOWED_ORIGINS');
$frontendUrl = rtrim((string) env('FRONTEND_URL', 'http://localhost:5173'), '/');
$appEnv = (string) env('APP_ENV', 'production');

$rawOrigins = is_string($configuredOrigins) && trim($configuredOrigins) !== ''
    ? explode(',', $configuredOrigins)
    : (in_array($appEnv, ['local', 'e2e', 'testing'], true)
        ? [
            $frontendUrl,
            'http://localhost:5173',
            'http://127.0.0.1:5173',
            'http://localhost:4173',
            'http://127.0.0.1:4173',
        ]
        : [$frontendUrl]);

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    'allowed_origins' => array_values(array_unique(array_filter(array_map(
        static fn (string $origin): string => rtrim(trim($origin), '/'),
        $rawOrigins
    )))),

    'allowed_origins_patterns' => [],

    'allowed_headers' => [
        'Accept',
        'Authorization',
        'Content-Type',
        'Origin',
        'X-Requested-With',
        'X-XSRF-TOKEN',
        'X-Request-Id',
        'X-Attempt-Lease',
        'Idempotency-Key',
    ],

    'exposed_headers' => [
        'X-Request-Id',
        'Retry-After',
    ],

    'max_age' => 600,

    'supports_credentials' => true,
];
