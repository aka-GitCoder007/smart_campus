<?php

declare(strict_types=1);

namespace SmartCampus\Middleware;

use SmartCampus\Core\ApiException;

/**
 * File-Based Rate Limiter for Login and Password Recovery Endpoints
 */
final class RateLimitMiddleware
{
    private static function storageDir(): string
    {
        $dir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'logs' . DIRECTORY_SEPARATOR . 'ratelimit';
        if (!is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }
        return $dir;
    }

    public static function check(string $action, string $key, int $maxAttempts, int $windowSeconds): void
    {
        $file = self::storageDir() . DIRECTORY_SEPARATOR . hash('sha256', $action . '|' . $key) . '.json';
        $now = time();
        $attempts = [];

        if (is_file($file)) {
            $raw = @file_get_contents($file);
            if (is_string($raw)) {
                $decoded = json_decode($raw, true);
                if (is_array($decoded)) {
                    $attempts = array_values(array_filter(
                        $decoded,
                        static fn (mixed $ts): bool => is_int($ts) && ($now - $ts) < $windowSeconds
                    ));
                }
            }
        }

        if (count($attempts) >= $maxAttempts) {
            throw new ApiException(
                'Too many attempts. Please wait before trying again.',
                429,
                'RATE_LIMITED'
            );
        }

        $attempts[] = $now;
        @file_put_contents($file, json_encode($attempts), LOCK_EX);
    }

    public static function clear(string $action, string $key): void
    {
        $file = self::storageDir() . DIRECTORY_SEPARATOR . hash('sha256', $action . '|' . $key) . '.json';
        if (is_file($file)) {
            @unlink($file);
        }
    }
}

