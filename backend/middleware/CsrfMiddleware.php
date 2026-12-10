<?php

declare(strict_types=1);

namespace SmartCampus\Middleware;

use SmartCampus\Core\ApiException;
use SmartCampus\Core\Request;
use SmartCampus\Core\Session;

/**
 * CSRF Protection Middleware
 * Generates per-session tokens and validates X-CSRF-Token on state-changing requests.
 */
final class CsrfMiddleware
{
    public static function getOrCreateToken(): string
    {
        Session::start();
        $token = Session::get('csrf_token');
        if (!is_string($token) || strlen($token) < 32) {
            $token = bin2hex(random_bytes(32));
            Session::set('csrf_token', $token);
        }
        return $token;
    }

    public static function rotateToken(): string
    {
        Session::start();
        $token = bin2hex(random_bytes(32));
        Session::set('csrf_token', $token);
        return $token;
    }

    public static function handle(Request $request): void
    {
        if (in_array($request->getMethod(), ['GET', 'HEAD', 'OPTIONS'], true)) {
            return;
        }

        Session::start();
        $expected = Session::get('csrf_token');
        $provided = $request->getHeader('x-csrf-token');

        if (!is_string($expected) || $expected === '' || !is_string($provided) || $provided === '') {
            throw ApiException::forbidden('Missing CSRF token.', 'CSRF_MISSING');
        }

        if (!hash_equals($expected, $provided)) {
            throw ApiException::forbidden('Invalid CSRF token.', 'CSRF_INVALID');
        }
    }
}

