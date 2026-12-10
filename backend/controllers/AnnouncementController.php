<?php

declare(strict_types=1);

namespace SmartCampus\Controllers;

use SmartCampus\Core\Request;
use SmartCampus\Middleware\AuthMiddleware;
use SmartCampus\Services\AnnouncementService;

final class AnnouncementController
{
    private AnnouncementService $service;

    public function __construct(?AnnouncementService $service = null)
    {
        $this->service = $service ?? new AnnouncementService();
    }

    public function index(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->listForUser($user, [
                'category' => $request->query('category'),
                'search' => $request->query('search'),
                'status' => $request->query('status'),
            ]),
        ];
    }

    public function markAsRead(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return [
            'status' => 200,
            'message' => 'Marked as read.',
            'data' => $this->service->markAsRead((string) $request->param('id'), (string) $user['id']),
        ];
    }

    public function create(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 201, 'message' => 'Announcement created.', 'data' => $this->service->create($request->getBody(), $user)];
    }

    public function update(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Announcement updated.', 'data' => $this->service->update((string) $request->param('id'), $request->getBody(), $user)];
    }

    public function publish(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Announcement published.', 'data' => $this->service->publish((string) $request->param('id'), $user)];
    }

    public function archive(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Announcement archived.', 'data' => $this->service->archive((string) $request->param('id'), $user)];
    }

    public function deleteFacultyDraft(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Draft deleted.', 'data' => $this->service->deleteFacultyDraft((string) $request->param('id'), $user)];
    }
}

