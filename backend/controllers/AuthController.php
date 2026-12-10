<?php

declare(strict_types=1);

namespace SmartCampus\Controllers;

use SmartCampus\Core\Request;
use SmartCampus\Middleware\AuthMiddleware;
use SmartCampus\Middleware\CsrfMiddleware;
use SmartCampus\Services\AuthService;
use SmartCampus\Services\PasswordResetService;

/**
 * Authentication & CSRF Controller
 */
final class AuthController
{
    private AuthService $authService;
    private PasswordResetService $resetService;

    public function __construct(?AuthService $authService = null, ?PasswordResetService $resetService = null)
    {
        $this->authService = $authService ?? new AuthService();
        $this->resetService = $resetService ?? new PasswordResetService();
    }

    /**
     * GET /api/auth/csrf
     * @return array<string, mixed>
     */
    public function csrf(Request $request): array
    {
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => [
                'csrfToken' => CsrfMiddleware::getOrCreateToken(),
            ],
        ];
    }

    /**
     * POST /api/auth/login
     * @return array<string, mixed>
     */
    public function login(Request $request): array
    {
        $identifier = (string) $request->input('identifier', '');
        $password = (string) $request->input('password', '');
        $role = (string) $request->input('role', '');
        $rememberMe = (bool) $request->input('rememberMe', false);

        $result = $this->authService->login(
            $identifier,
            $password,
            $role,
            $rememberMe,
            $request->getClientIp()
        );

        return [
            'status' => 200,
            'message' => 'Signed in successfully.',
            'data' => $result,
        ];
    }

    /**
     * POST /api/auth/register
     * @return array<string, mixed>
     */
    public function register(Request $request): array
    {
        return [
            'status' => 201,
            'message' => 'Student account registered.',
            'data' => $this->authService->registerStudent($request->getBody()),
        ];
    }

    /**
     * POST /api/auth/logout
     * @return array<string, mixed>
     */
    public function logout(Request $request): array
    {
        return [
            'status' => 200,
            'message' => 'Signed out successfully.',
            'data' => $this->authService->logout(),
        ];
    }

    /**
     * GET /api/auth/me (and /api/auth/session alias)
     * @return array<string, mixed>
     */
    public function me(Request $request): array
    {
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->authService->getAuthenticatedProfile(),
        ];
    }

    /**
     * POST /api/auth/forgot-password
     * @return array<string, mixed>
     */
    public function forgotPassword(Request $request): array
    {
        $email = (string) $request->input('email', '');
        $result = $this->resetService->requestReset($email, $request->getClientIp());

        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $result,
        ];
    }

    /**
     * POST /api/auth/reset-password
     * @return array<string, mixed>
     */
    public function resetPassword(Request $request): array
    {
        $token = (string) $request->input('token', '');
        $password = (string) $request->input('password', '');
        $result = $this->resetService->resetPassword($token, $password);

        return [
            'status' => 200,
            'message' => 'Password has been reset successfully.',
            'data' => $result,
        ];
    }

    /**
     * POST /api/auth/change-password
     * @return array<string, mixed>
     */
    public function changePassword(Request $request): array
    {
        $user = AuthMiddleware::currentUser();
        $currentPassword = (string) $request->input('currentPassword', '');
        $newPassword = (string) $request->input('newPassword', '');

        $result = $this->authService->changePassword(
            (string) ($user['id'] ?? ''),
            $currentPassword,
            $newPassword
        );

        return [
            'status' => 200,
            'message' => 'Password updated successfully.',
            'data' => $result,
        ];
    }
}

