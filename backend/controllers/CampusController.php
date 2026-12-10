<?php

declare(strict_types=1);

namespace SmartCampus\Controllers;

use SmartCampus\Core\Request;
use SmartCampus\Middleware\AuthMiddleware;
use SmartCampus\Services\CampusService;

final class CampusController
{
    private CampusService $service;

    public function __construct(?CampusService $service = null)
    {
        $this->service = $service ?? new CampusService();
    }

    public function resources(Request $request): array
    {
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->getPublishedResources()];
    }

    public function events(Request $request): array
    {
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->getPublishedEvents()];
    }

    public function adminResources(Request $request): array
    {
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->getAllAdmin()];
    }

    public function adminCreateResource(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        $body = $request->getBody();
        return ['status' => 201, 'message' => 'Campus resource created.', 'data' => $this->service->saveResource((string) ($body['kind'] ?? ''), null, $body, $actor)];
    }

    public function adminUpdateResource(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Campus resource updated.', 'data' => $this->service->saveResource((string) $request->param('kind'), (string) $request->param('id'), $request->getBody(), $actor)];
    }

    public function adminCreateEvent(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 201, 'message' => 'Calendar event created.', 'data' => $this->service->saveEvent(null, $request->getBody(), $actor)];
    }

    public function adminUpdateEvent(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Calendar event updated.', 'data' => $this->service->saveEvent((string) $request->param('id'), $request->getBody(), $actor)];
    }
}

