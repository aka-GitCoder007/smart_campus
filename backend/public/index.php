<?php

declare(strict_types=1);

/**
 * Smart Campus PHP 8+ API Front Controller
 * Base Path: /api/
 */

$backendRoot = dirname(__DIR__);

// PSR-4-style lightweight autoloader for SmartCampus\*
spl_autoload_register(static function (string $class) use ($backendRoot): void {
    $prefix = 'SmartCampus\\';
    if (!str_starts_with($class, $prefix)) {
        return;
    }

    $relative = substr($class, strlen($prefix));
    $parts = explode('\\', $relative);
    if (count($parts) < 2) {
        return;
    }

    $namespaceDir = strtolower(array_shift($parts));
    $file = $backendRoot . DIRECTORY_SEPARATOR . $namespaceDir . DIRECTORY_SEPARATOR . implode(DIRECTORY_SEPARATOR, $parts) . '.php';

    if (is_file($file)) {
        require_once $file;
    }
});

use SmartCampus\Core\ApiException;
use SmartCampus\Core\Request;
use SmartCampus\Core\Response;
use SmartCampus\Core\Router;

require_once $backendRoot . '/config/app.php';
ApiException::registerGlobalHandler();

/** @var array<string, mixed> $securityConfig */
$securityConfig = require $backendRoot . '/config/security.php';
$allowedOrigins = $securityConfig['cors']['allowed_origins'] ?? [];

// Restricted CORS Handling (never wildcard when credentials are included)
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && in_array($origin, $allowedOrigins, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, X-CSRF-Token');
    header('Vary: Origin');
}

// Handle CORS preflight cleanly
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$router = new Router();
$registerRoutes = require $backendRoot . '/routes/api.php';
$registerRoutes($router);

$request = Request::fromGlobals();
$result = $router->dispatch($request);

Response::success(
    $result['data'],
    $result['status'],
    $result['message']
);

