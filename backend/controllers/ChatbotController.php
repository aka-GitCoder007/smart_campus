<?php

declare(strict_types=1);

namespace SmartCampus\Controllers;

use SmartCampus\Core\Request;
use SmartCampus\Core\Response;
use SmartCampus\Core\Session;
use SmartCampus\Middleware\RateLimitMiddleware;
use SmartCampus\Services\ChatbotAiService;

final class ChatbotController
{
    private ChatbotAiService $service;

    public function __construct()
    {
        $this->service = new ChatbotAiService();
    }

    /**
     * @return array<string, mixed>
     */
    public function ask(Request $request): array
    {
        $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '127.0.0.1');
        RateLimitMiddleware::check('chatbot', $ip, 20, 60);

        Session::start();
        $role = (string) ($_SESSION['user_role'] ?? 'guest');
        if (!in_array($role, ['student', 'faculty', 'admin'], true)) {
            $role = 'guest';
        }

        $message = (string) $request->input('message', '');
        $rawHistory = $request->input('history', []);
        $history = is_array($rawHistory) ? $rawHistory : [];

        return [
            'status' => 200,
            'data' => $this->service->ask($message, $role, $history),
        ];
    }
}
