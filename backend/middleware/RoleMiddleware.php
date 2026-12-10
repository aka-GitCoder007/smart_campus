<?php

declare(strict_types=1);

namespace SmartCampus\Middleware;

use SmartCampus\Core\ApiException;
use SmartCampus\Core\Request;

/**
 * Role-Based Authorization & Resource Ownership Middleware
 * Validates user roles strictly against authoritative database records.
 */
final class RoleMiddleware
{
    /**
     * Returns a middleware callable enforcing one of the allowed roles.
     *
     * @param array<int, string> $allowedRoles
     */
    public static function require(array $allowedRoles): callable
    {
        return static function (Request $request) use ($allowedRoles): void {
            $user = AuthMiddleware::currentUser();
            if ($user === null) {
                AuthMiddleware::handle($request);
                $user = AuthMiddleware::currentUser();
            }

            if ($user === null || !in_array($user['role'], $allowedRoles, true)) {
                throw ApiException::forbidden(
                    'You do not have permission to access this resource.',
                    'FORBIDDEN'
                );
            }
        };
    }

    /**
     * Enforces resource ownership at the authorization layer.
     */
    public static function enforceOwnership(string $resourceOwnerId, string $authenticatedOwnerId, string $message = 'Unauthorized access to another user\'s resource.'): void
    {
        if ($resourceOwnerId === '' || $authenticatedOwnerId === '' || !hash_equals($resourceOwnerId, $authenticatedOwnerId)) {
            throw ApiException::forbidden($message, 'FORBIDDEN');
        }
    }
}

