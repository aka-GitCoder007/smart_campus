<?php

declare(strict_types=1);

/**
 * Security, Session, CORS & Rate-Limiting Configuration
 * Reads optional overrides from backend/.env via config/app.php.
 */

require_once __DIR__ . '/app.php';

$envValue = static function (string $key, string $default = ''): string {
    $val = $_ENV[$key] ?? getenv($key);
    return ($val === false || $val === null) ? $default : (string) $val;
};

$originsRaw = $envValue(
    'CORS_ALLOWED_ORIGINS',
    'http://localhost,http://127.0.0.1,http://localhost:8080,http://127.0.0.1:8080,http://localhost:4173,http://127.0.0.1:4173,http://smartcampus.local'
);

$allowedOrigins = array_values(array_filter(array_map('trim', explode(',', $originsRaw))));

return [
    'cors' => [
        'allowed_origins' => $allowedOrigins,
    ],
    'session' => [
        'name' => $envValue('SESSION_NAME', 'SMARTCAMPUS_SID'),
        'idle_timeout' => (int) $envValue('SESSION_IDLE_TIMEOUT', '1800'),
        'max_lifetime' => (int) $envValue('SESSION_MAX_LIFETIME', '86400'),
        'remember_lifetime' => (int) $envValue('SESSION_REMEMBER_LIFETIME', '604800'),
    ],
    'rate_limit' => [
        'login_max_attempts' => (int) $envValue('RATE_LIMIT_LOGIN_MAX', '10'),
        'recovery_max_attempts' => (int) $envValue('RATE_LIMIT_RECOVERY_MAX', '5'),
        'window_seconds' => (int) $envValue('RATE_LIMIT_WINDOW', '900'),
    ],
    'password_reset' => [
        'ttl_minutes' => (int) $envValue('PASSWORD_RESET_TTL_MINUTES', '30'),
    ],
];

