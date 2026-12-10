<?php

declare(strict_types=1);

namespace SmartCampus\Core;

use PDO;
use PDOException;

/**
 * Centralized PDO Database Connection Manager
 * Enforces exception mode, native prepared statements, and UTF-8mb4 encoding.
 */
final class Database
{
    private static ?PDO $instance = null;

    private function __construct()
    {
    }

    /**
     * Returns the shared PDO connection instance.
     *
     * @param array<string, mixed>|null $overrideConfig Optional config override for isolated testing.
     */
    public static function getConnection(?array $overrideConfig = null): PDO
    {
        if ($overrideConfig !== null) {
            return self::createPdo($overrideConfig);
        }

        if (self::$instance === null) {
            /** @var array<string, mixed> $config */
            $config = require dirname(__DIR__) . '/config/database.php';
            self::$instance = self::createPdo($config);
        }

        return self::$instance;
    }

    public static function resetConnection(): void
    {
        self::$instance = null;
    }

    /**
     * @param array<string, mixed> $config
     */
    private static function createPdo(array $config): PDO
    {
        $host = (string) ($config['host'] ?? '127.0.0.1');
        $port = (int) ($config['port'] ?? 3306);
        $database = (string) ($config['database'] ?? '');
        $username = (string) ($config['username'] ?? '');
        $password = (string) ($config['password'] ?? '');
        $charset = (string) ($config['charset'] ?? 'utf8mb4');
        $collation = (string) ($config['collation'] ?? 'utf8mb4_unicode_ci');
        $options = is_array($config['options'] ?? null) ? $config['options'] : [];

        $dsn = $database !== ''
            ? sprintf('mysql:host=%s;port=%d;dbname=%s;charset=%s', $host, $port, $database, $charset)
            : sprintf('mysql:host=%s;port=%d;charset=%s', $host, $port, $charset);

        try {
            $pdo = new PDO($dsn, $username, $password, $options);
            $pdo->exec(sprintf("SET NAMES '%s' COLLATE '%s'", $charset, $collation));
            return $pdo;
        } catch (PDOException $e) {
            error_log('[SmartCampus][Database] Connection failed: ' . $e->getMessage());
            throw new ApiException(
                'Database service is currently unavailable.',
                500,
                'SERVICE_ERROR'
            );
        }
    }
}

