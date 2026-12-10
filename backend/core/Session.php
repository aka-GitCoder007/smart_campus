<?php

declare(strict_types=1);

namespace SmartCampus\Core;

/**
 * Native PHP Session Manager
 * Enforces HttpOnly, SameSite=Lax, conditional Secure cookies,
 * idle timeout, absolute expiration, and session ID regeneration on login.
 */
final class Session
{
    private static bool $started = false;

    public static function start(bool $rememberMe = false): void
    {
        if (self::$started) {
            self::enforceTimeouts();
            return;
        }

        /** @var array<string, mixed> $sec */
        $sec = require dirname(__DIR__) . '/config/security.php';
        $sessCfg = $sec['session'];

        if (PHP_SAPI !== 'cli' && session_status() === PHP_SESSION_NONE) {
            $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
                || (($_SERVER['SERVER_PORT'] ?? null) === '443');

            $cookieLifetime = $rememberMe ? (int) $sessCfg['remember_lifetime'] : 0;

            ini_set('session.use_strict_mode', '1');
            ini_set('session.use_only_cookies', '1');
            session_name((string) $sessCfg['name']);
            session_set_cookie_params([
                'lifetime' => $cookieLifetime,
                'path' => '/',
                'domain' => '',
                'secure' => $isHttps,
                'httponly' => true,
                'samesite' => 'Lax',
            ]);
            session_start();
        } elseif (PHP_SAPI === 'cli' && !isset($_SESSION)) {
            $_SESSION = [];
        }

        self::$started = true;
        self::enforceTimeouts();
    }

    public static function regenerate(): void
    {
        self::start();
        if (PHP_SAPI !== 'cli' && session_status() === PHP_SESSION_ACTIVE) {
            session_regenerate_id(true);
        }
        $now = time();
        $_SESSION['_created_at'] = $now;
        $_SESSION['_last_activity'] = $now;
    }

    public static function set(string $key, mixed $value): void
    {
        self::start();
        $_SESSION[$key] = $value;
    }

    public static function get(string $key, mixed $default = null): mixed
    {
        self::start();
        return $_SESSION[$key] ?? $default;
    }

    public static function has(string $key): bool
    {
        self::start();
        return array_key_exists($key, $_SESSION);
    }

    public static function destroy(): void
    {
        if (PHP_SAPI !== 'cli' && session_status() === PHP_SESSION_ACTIVE) {
            $_SESSION = [];
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                [
                    'expires' => time() - 42000,
                    'path' => $params['path'] ?? '/',
                    'domain' => $params['domain'] ?? '',
                    'secure' => (bool) ($params['secure'] ?? false),
                    'httponly' => true,
                    'samesite' => $params['samesite'] ?? 'Lax',
                ]
            );
            session_destroy();
        } else {
            $_SESSION = [];
        }
        self::$started = false;
    }

    public static function resetForTests(): void
    {
        $_SESSION = [];
        self::$started = false;
    }

    private static function enforceTimeouts(): void
    {
        if (!isset($_SESSION['user_id'])) {
            return;
        }

        /** @var array<string, mixed> $sec */
        $sec = require dirname(__DIR__) . '/config/security.php';
        $idleTimeout = (int) $sec['session']['idle_timeout'];
        $maxLifetime = !empty($_SESSION['remember_me'])
            ? (int) $sec['session']['remember_lifetime']
            : (int) $sec['session']['max_lifetime'];

        $now = time();
        $createdAt = (int) ($_SESSION['_created_at'] ?? $now);
        $lastActivity = (int) ($_SESSION['_last_activity'] ?? $now);

        if (($now - $lastActivity) > $idleTimeout || ($now - $createdAt) > $maxLifetime) {
            self::destroy();
            return;
        }

        $_SESSION['_last_activity'] = $now;
    }
}

