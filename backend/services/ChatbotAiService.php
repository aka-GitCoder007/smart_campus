<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use SmartCampus\Core\ApiException;

/**
 * Gemini AI Integration Service for Hybrid Smart Campus Assistant
 */
final class ChatbotAiService
{
    private const MAX_MESSAGE_LENGTH = 400;
    private const MAX_HISTORY_TURNS = 6;
    private const MAX_HISTORY_ITEM_LENGTH = 300;

    /**
     * @param array<int, array<string, mixed>> $history
     * @return array<string, string>
     */
    public function ask(string $message, string $role = 'guest', array $history = []): array
    {
        $cleanMessage = trim($message);
        if ($cleanMessage === '') {
            throw ApiException::validation('Message is required.', ['message' => 'Please enter a question.']);
        }
        if (mb_strlen($cleanMessage) > self::MAX_MESSAGE_LENGTH) {
            throw ApiException::validation(
                sprintf('Message must be %d characters or fewer.', self::MAX_MESSAGE_LENGTH),
                ['message' => 'Message too long.']
            );
        }

        $apiKey = trim((string) ($_ENV['GEMINI_API_KEY'] ?? getenv('GEMINI_API_KEY') ?: ''));
        if ($apiKey === '') {
            throw new ApiException('AI assistant is not configured.', 503, 'AI_UNAVAILABLE');
        }

        $model = trim((string) ($_ENV['GEMINI_MODEL'] ?? getenv('GEMINI_MODEL') ?: 'gemini-3.5-flash-lite'));
        if ($model === '' || $model === 'gemini-2.5-flash') {
            $model = 'gemini-3.5-flash-lite';
        }

        $contents = [];
        $recentHistory = array_slice($history, -self::MAX_HISTORY_TURNS);
        foreach ($recentHistory as $item) {
            if (!is_array($item)) {
                continue;
            }
            $sender = ($item['sender'] ?? '') === 'user' ? 'user' : 'model';
            $text = trim((string) ($item['text'] ?? ''));
            if ($text === '') {
                continue;
            }
            if (mb_strlen($text) > self::MAX_HISTORY_ITEM_LENGTH) {
                $text = mb_substr($text, 0, self::MAX_HISTORY_ITEM_LENGTH);
            }
            $contents[] = [
                'role' => $sender,
                'parts' => [['text' => $text]],
            ];
        }

        $contents[] = [
            'role' => 'user',
            'parts' => [['text' => $cleanMessage]],
        ];

        $payload = [
            'systemInstruction' => [
                'parts' => [['text' => $this->buildSystemInstruction($role)]],
            ],
            'contents' => $contents,
            'generationConfig' => [
                'temperature' => 0.4,
                'maxOutputTokens' => 260,
            ],
        ];

        $url = sprintf(
            'https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent?key=%s',
            rawurlencode($model),
            rawurlencode($apiKey)
        );

        $ch = curl_init($url);
        if ($ch === false) {
            throw new ApiException('AI assistant is temporarily unavailable.', 502, 'AI_UPSTREAM_ERROR');
        }

        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            CURLOPT_TIMEOUT => 20,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_SSL_VERIFYPEER => true,
        ]);

        $raw = curl_exec($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr = curl_errno($ch);
        curl_close($ch);

        if ($curlErr !== 0 || !is_string($raw) || $httpCode < 200 || $httpCode >= 300) {
            $errJson = is_string($raw) ? json_decode($raw, true) : null;
            $errMsg = is_array($errJson) ? (string) ($errJson['error']['message'] ?? '') : '';
            $errMsg = preg_replace('/key=[^&\s]+/i', 'key=REDACTED', $errMsg) ?? '';
            error_log(sprintf(
                '[SmartCampus ChatbotAiService] category=upstream_error http=%d curl_errno=%d model=%s detail=%s',
                $httpCode,
                $curlErr,
                $model,
                substr($errMsg, 0, 200)
            ));
            throw new ApiException('AI assistant is temporarily unavailable.', 502, 'AI_UPSTREAM_ERROR');
        }

        $decoded = json_decode($raw, true);
        $replyText = trim((string) ($decoded['candidates'][0]['content']['parts'][0]['text'] ?? ''));
        if ($replyText === '') {
            throw new ApiException('AI assistant returned an empty response.', 502, 'AI_UPSTREAM_ERROR');
        }

        return [
            'reply' => $replyText,
            'source' => 'gemini',
        ];
    }

    private function buildSystemInstruction(string $role): string
    {
        $roleGuidance = match ($role) {
            'student' => 'The user is a Student. Guide them to Student Portal sections: Dashboard, Academics (subjects, timetable, marks & results), Attendance, Announcements, Student Support (tickets), Campus Info, My Profile, and Settings.',
            'faculty' => 'The user is a Faculty member. Guide them to Faculty Portal sections: Dashboard, My Classes, Student Directory, Mark Attendance, Marks and Results (assessments), Announcements, and Faculty Profile.',
            'admin' => 'The user is an Administrator. Guide them to Admin Portal sections: Dashboard, Student Management, Faculty Management, Departments, Academic Management (courses, subjects, timetables), Attendance Monitoring, Announcements, Support Ticket Management, Campus Info, and Admin Settings.',
            default => 'The user is a Guest (not signed in). Guide them to Sign In, Student Registration, or Forgot Password, and explain general Smart Campus capabilities.',
        };

        return "You are the Smart Campus Assistant for a university Smart Campus Management System.\n"
            . "{$roleGuidance}\n"
            . "You also act as a helpful general knowledge and educational tutor. Answer programming (JavaScript, Python, C, etc.), science, mathematics, technology, and everyday general knowledge questions directly with clear explanations and simple examples. Do not refuse ordinary educational questions or redirect users to professors or course materials.\n"
            . "Rules:\n"
            . "1. Be concise, helpful, and friendly.\n"
            . "2. For campus-specific queries, provide navigation and academic workflow guidance.\n"
            . "3. NEVER invent or fabricate live student records, marks, attendance percentages, or timetable slots.\n"
            . "4. NEVER claim to modify the database or expose private user data.";
    }
}

