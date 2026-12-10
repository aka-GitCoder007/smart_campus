<?php

declare(strict_types=1);

namespace SmartCampus\Controllers;

use SmartCampus\Core\Request;
use SmartCampus\Middleware\AuthMiddleware;
use SmartCampus\Services\TicketService;

final class TicketController
{
    private TicketService $service;

    public function __construct(?TicketService $service = null)
    {
        $this->service = $service ?? new TicketService();
    }

    public function index(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->listTickets($user, [
                'status' => $request->query('status'),
                'category' => $request->query('category'),
                'departmentId' => $request->query('departmentId'),
                'search' => $request->query('search'),
            ]),
        ];
    }

    public function show(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->getDetails((string) $request->param('id'), $user)];
    }

    public function create(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 201, 'message' => 'Support ticket created.', 'data' => $this->service->create($request->getBody(), $user)];
    }

    public function reply(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 201, 'message' => 'Reply posted.', 'data' => $this->service->addReply((string) $request->param('id'), $request->getBody(), $user)];
    }

    public function updateStatus(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Ticket status updated.', 'data' => $this->service->updateStatus((string) $request->param('id'), (string) $request->input('status', ''), $user)];
    }
}

