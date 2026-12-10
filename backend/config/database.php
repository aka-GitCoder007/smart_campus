<?php

declare(strict_types=1);

/**
 * MariaDB / MySQL PDO Configuration
 * Loads credentials strictly from environment variables (never hardcoded production secrets).
 */

require_once __DIR__ . '/app.php';

$envValue = static function (string $key, string $default = ''): string {
    $val = $_ENV[$key] ?? getenv($key);
    return ($val === false || $val === null) ? $default : (string) $val;
};

return [
    'host' => $envValue('DB_HOST', '127.0.0.1'),
    'port' => (int) $envValue('DB_PORT', '3306'),
    'database' => $envValue('DB_DATABASE', 'student_management_system'),
    'username' => $envValue('DB_USERNAME', 'root'),
    'password' => $envValue('DB_PASSWORD', ''),
    'charset' => $envValue('DB_CHARSET', 'utf8mb4'),
    'collation' => 'utf8mb4_unicode_ci',
    'options' => [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::ATTR_STRINGIFY_FETCHES => false,
    ],
];

