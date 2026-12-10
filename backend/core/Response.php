<?php

declare(strict_types=1);

namespace SmartCampus\Core;

/**
 * Standardized JSON Response Utility
 * Preserves the Smart Campus frontend response envelope:
 *   Success: { ok: true,  status, message, data, timestamp }
 *   Error:   { ok: false, status, error, message, code, fields?, timestamp }
 */
final class Response
{
    /**
     * @param mixed $data
     * @return array<string, mixed>
     */
    public static function buildSuccessPayload(mixed $data = [], int $status = 200, string $message = 'OK'): array
    {
        return [
            'ok' => true,
            'status' => $status,
            'message' => $message,
            'data' => $data,
            'timestamp' => gmdate('c'),
        ];
    }

    /**
     * @param array<string, string> $fields
     * @return array<string, mixed>
     */
    public static function buildErrorPayload(
        string $error,
        int $status = 422,
        string $code = 'VALIDATION_ERROR',
        array $fields = []
    ): array {
        $payload = [
            'ok' => false,
            'status' => $status,
            'error' => $error,
            'message' => $error,
            'code' => $code,
            'timestamp' => gmdate('c'),
        ];

        if (!empty($fields)) {
            $payload['fields'] = $fields;
        }

        return $payload;
    }

    public static function success(mixed $data = [], int $status = 200, string $message = 'OK'): never
    {
        self::emitJson(self::buildSuccessPayload($data, $status, $message), $status);
    }

    /**
     * @param array<string, string> $fields
     */
    public static function error(
        string $error,
        int $status = 422,
        string $code = 'VALIDATION_ERROR',
        array $fields = []
    ): never {
        self::emitJson(self::buildErrorPayload($error, $status, $code, $fields), $status);
    }

    /**
     * @param array<string, mixed> $payload
     */
    private static function emitJson(array $payload, int $status): never
    {
        if (!headers_sent()) {
            http_response_code($status);
            header('Content-Type: application/json; charset=utf-8');
        }

        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        exit;
    }
}

