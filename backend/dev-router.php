<?php

declare(strict_types=1);

/**
 * Local Dev Router for `npm run dev` (`php -S localhost:8080 backend/dev-router.php`).
 * Routes `/api/*` to `backend/public/index.php` and serves static frontend files from project root.
 */

$uriPath = (string) (parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');

if ($uriPath === '/api' || str_starts_with($uriPath, '/api/')) {
    require __DIR__ . '/public/index.php';
    return true;
}

$root = dirname(__DIR__);
$target = realpath($root . $uriPath);

if ($uriPath !== '/' && $target !== false && str_starts_with($target, $root) && is_file($target)) {
    return false; // Let PHP built-in server serve the static file with proper MIME type
}

require $root . '/index.html';
return true;

