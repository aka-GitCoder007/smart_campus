<?php

declare(strict_types=1);

namespace SmartCampus\Core;

/**
 * Prefix-based Unique ID Generator matching frontend mockData conventions.
 */
final class IdGenerator
{
    public static function generate(string $prefix): string
    {
        $stamp = strtoupper(base_convert((string) time(), 10, 36));
        $rand = strtoupper(bin2hex(random_bytes(3)));
        return sprintf('%s-%s%s', $prefix, substr($stamp, -4), $rand);
    }
}

