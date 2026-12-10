<?php

declare(strict_types=1);

namespace SmartCampus\Middleware;

use PDO;
use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;
use SmartCampus\Core\Request;
use SmartCampus\Core\Session;

/**
 * Authentication Middleware
 * Validates PHP session, retrieves live user from MariaDB, verifies Active/Provisional
 * status, and never trusts client-supplied user IDs or roles.
 */
final class AuthMiddleware
{
    /** @var array<string, mixed>|null */
    private static ?array $currentUser = null;

    public static function handle(Request $request): void
    {
        Session::start();
        $userId = Session::get('user_id');

        if (!is_string($userId) || $userId === '') {
            self::$currentUser = null;
            throw ApiException::unauthorized('Authentication required. Please sign in.');
        }

        $pdo = Database::getConnection();
        $user = self::fetchLiveUser($pdo, $userId);

        if ($user === null) {
            Session::destroy();
            self::$currentUser = null;
            throw ApiException::unauthorized('Session is no longer valid.');
        }

        $restriction = self::checkAccountRestriction($pdo, $user);
        if ($restriction !== null) {
            Session::destroy();
            self::$currentUser = null;
            throw ApiException::forbidden($restriction, 'ACCOUNT_RESTRICTED');
        }

        // Sync authoritative role into session if needed, but always use DB record
        self::$currentUser = $user;
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function currentUser(): ?array
    {
        return self::$currentUser;
    }

    public static function clearCurrentUser(): void
    {
        self::$currentUser = null;
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function fetchLiveUser(PDO $pdo, string $userId): ?array
    {
        $stmt = $pdo->prepare(
            'SELECT id, role, name, email, institutional_id, status, avatar_color, created_at, updated_at
             FROM users
             WHERE id = :id
             LIMIT 1'
        );
        $stmt->execute([':id' => $userId]);
        $row = $stmt->fetch();
        if (!$row) {
            return null;
        }

        return [
            'id' => $row['id'],
            'role' => $row['role'],
            'name' => $row['name'],
            'email' => $row['email'],
            'institutionalId' => $row['institutional_id'],
            'status' => $row['status'],
            'avatarColor' => $row['avatar_color'],
        ];
    }

    public static function checkAccountRestriction(PDO $pdo, array $user): ?string
    {
        $restricted = ['Inactive', 'Archived', 'Pending Approval'];
        if (in_array($user['status'], $restricted, true)) {
            return sprintf('Your account is %s and cannot access campus portals.', strtolower((string) $user['status']));
        }

        if ($user['role'] === 'student') {
            $stmt = $pdo->prepare('SELECT status FROM students WHERE user_id = :uid LIMIT 1');
            $stmt->execute([':uid' => $user['id']]);
            $stu = $stmt->fetch();
            if ($stu && in_array($stu['status'], $restricted, true)) {
                return sprintf('Student account is %s and cannot stay signed in.', strtolower((string) $stu['status']));
            }
        } elseif ($user['role'] === 'faculty') {
            $stmt = $pdo->prepare('SELECT status FROM faculty WHERE user_id = :uid LIMIT 1');
            $stmt->execute([':uid' => $user['id']]);
            $fac = $stmt->fetch();
            if ($fac && in_array($fac['status'], ['Inactive', 'Archived'], true)) {
                return sprintf('Faculty account is %s and cannot stay signed in.', strtolower((string) $fac['status']));
            }
        }

        return null;
    }
}

