<?php

declare(strict_types=1);

namespace SmartCampus\Controllers;

use SmartCampus\Core\Request;
use SmartCampus\Middleware\AuthMiddleware;
use SmartCampus\Services\FacultyService;
use SmartCampus\Services\ProfilePhotoService;

/**
 * Faculty Portal Profile Controller
 */
final class FacultyController
{
    private FacultyService $service;

    public function __construct(?FacultyService $service = null)
    {
        $this->service = $service ?? new FacultyService();
    }

    public function profile(Request $request): array
    {
        $user = AuthMiddleware::currentUser();
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->getProfile((string) $user['id'], true)];
    }

    public function updateProfile(Request $request): array
    {
        $user = AuthMiddleware::currentUser();
        return ['status' => 200, 'message' => 'Profile updated.', 'data' => $this->service->updateOwnProfile((string) $user['id'], $request->getBody())];
    }

    public function uploadPhoto(Request $request): array
    {
        $user = AuthMiddleware::currentUser();
        $data = (new ProfilePhotoService())->uploadForUser((string) $user['id'], 'faculty', $_FILES['photo'] ?? []);
        return ['status' => 200, 'message' => 'Profile photo updated.', 'data' => $data];
    }
}

