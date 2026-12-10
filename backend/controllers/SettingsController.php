<?php

declare(strict_types=1);

namespace SmartCampus\Controllers;

use SmartCampus\Core\Request;
use SmartCampus\Middleware\AuthMiddleware;
use SmartCampus\Services\SettingsService;

final class SettingsController
{
    private SettingsService $service;

    public function __construct(?SettingsService $service = null)
    {
        $this->service = $service ?? new SettingsService();
    }

    public function getPreferences(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->getUserPreferences((string) $user['id'])];
    }

    public function updatePreferences(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Preferences saved.', 'data' => $this->service->updateUserPreferences((string) $user['id'], $request->getBody())];
    }

    public function resetPreferences(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Preferences reset.', 'data' => $this->service->resetUserPreferences((string) $user['id'])];
    }

    public function getSettings(Request $request): array
    {
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->getSystemConfig()];
    }

    public function updateSettings(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Settings updated.', 'data' => $this->service->updateSystemConfig($request->getBody(), $actor)];
    }

    public function updateAdminProfile(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Administrator profile updated.', 'data' => $this->service->updateAdminProfile((string) $actor['id'], $request->getBody())];
    }

    public function setUserStatus(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Account status updated.', 'data' => $this->service->setUserStatus((string) $request->param('id'), (string) $request->input('status', ''), $actor)];
    }
}

