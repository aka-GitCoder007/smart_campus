<?php

declare(strict_types=1);

/**
 * Application Configuration Loader
 * Reads environment variables from backend/.env without external dependencies.
 */

(static function (): void {
    $envPath = dirname(__DIR__) . DIRECTORY_SEPARATOR . '.env';
    if (!is_file($envPath) || !is_readable($envPath)) {
        return;
    }

    $lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        return;
    }

    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '#')) {
            continue;
        }

        $eqPos = strpos($trimmed, '=');
        if ($eqPos === false) {
            continue;
        }

        $key = trim(substr($trimmed, 0, $eqPos));
        $val = trim(substr($trimmed, $eqPos + 1));

        // Strip matching surrounding quotes if present
        if (strlen($val) >= 2) {
            $first = $val[0];
            $last = $val[strlen($val) - 1];
            if (($first === '"' && $last === '"') || ($first === "'" && $last === "'")) {
                $val = substr($val, 1, -1);
            }
        }

        if ($key !== '' && getenv($key) === false && !array_key_exists($key, $_ENV)) {
            putenv($key . '=' . $val);
            $_ENV[$key] = $val;
        }
    }
})();

$envValue = static function (string $key, string $default = ''): string {
    $val = $_ENV[$key] ?? getenv($key);
    return ($val === false || $val === null) ? $default : (string) $val;
};

$timezone = $envValue('APP_TIMEZONE', 'UTC');
if (@date_default_timezone_set($timezone) === false) {
    date_default_timezone_set('UTC');
    $timezone = 'UTC';
}

return [
    'name' => 'Smart Campus API',
    'env' => $envValue('APP_ENV', 'production'),
    'debug' => filter_var($envValue('APP_DEBUG', 'false'), FILTER_VALIDATE_BOOLEAN),
    'timezone' => $timezone,
];

