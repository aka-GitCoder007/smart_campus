<?php

declare(strict_types=1);

namespace SmartCampus\Controllers;

use SmartCampus\Core\Request;
use SmartCampus\Middleware\AuthMiddleware;
use SmartCampus\Services\ProfilePhotoService;
use SmartCampus\Services\StudentService;

/**
 * Student Portal Profile Controller
 */
final class StudentController
{
    private StudentService $service;

    public function __construct(?StudentService $service = null)
    {
        $this->service = $service ?? new StudentService();
    }

    public function profile(Request $request): array
    {
        $user = AuthMiddleware::currentUser();
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->getProfileByUserId((string) $user['id'])];
    }

    public function updateProfile(Request $request): array
    {
        $user = AuthMiddleware::currentUser();
        return ['status' => 200, 'message' => 'Profile updated.', 'data' => $this->service->updateOwnProfile((string) $user['id'], $request->getBody())];
    }

    public function uploadPhoto(Request $request): array
    {
        $user = AuthMiddleware::currentUser();
        $data = (new ProfilePhotoService())->uploadForUser((string) $user['id'], 'student', $_FILES['photo'] ?? []);
        return ['status' => 200, 'message' => 'Profile photo updated.', 'data' => $data];
    }
}

