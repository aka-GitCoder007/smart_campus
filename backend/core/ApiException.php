<?php

declare(strict_types=1);

namespace SmartCampus\Core;

use RuntimeException;
use Throwable;

/**
 * Centralized API Exception & Safe Error Handler
 * Ensures sensitive internal errors and stack traces are never exposed to clients.
 */
class ApiException extends RuntimeException
{
    private int $httpStatus;
    private string $errorCode;
    /** @var array<string, string> */
    private array $fields;

    /**
     * @param array<string, string> $fields
     */
    public function __construct(
        string $message,
        int $httpStatus = 422,
        string $errorCode = 'VALIDATION_ERROR',
        array $fields = [],
        ?Throwable $previous = null
    ) {
        parent::__construct($message, $httpStatus, $previous);
        $this->httpStatus = $httpStatus;
        $this->errorCode = $errorCode;
        $this->fields = $fields;
    }

    public function getHttpStatus(): int
    {
        return $this->httpStatus;
    }

    public function getErrorCode(): string
    {
        return $this->errorCode;
    }

    /**
     * @return array<string, string>
     */
    public function getFields(): array
    {
        return $this->fields;
    }

    public static function badRequest(string $message = 'Invalid request.', string $code = 'INVALID_REQUEST'): self
    {
        return new self($message, 400, $code);
    }

    public static function unauthorized(string $message = 'Authentication required.', string $code = 'UNAUTHENTICATED'): self
    {
        return new self($message, 401, $code);
    }

    public static function forbidden(string $message = 'Access denied.', string $code = 'FORBIDDEN'): self
    {
        return new self($message, 403, $code);
    }

    public static function notFound(string $message = 'Requested resource was not found.', string $code = 'NOT_FOUND'): self
    {
        return new self($message, 404, $code);
    }

    public static function conflict(string $message = 'Resource conflict detected.', string $code = 'CONFLICT'): self
    {
        return new self($message, 409, $code);
    }

    /**
     * @param array<string, string> $fields
     */
    public static function validation(string $message = 'Validation failed.', array $fields = [], string $code = 'VALIDATION_ERROR'): self
    {
        return new self($message, 422, $code, $fields);
    }

    public static function serverError(string $message = 'An unexpected server error occurred.'): self
    {
        return new self($message, 500, 'SERVICE_ERROR');
    }

    /**
     * Converts any Throwable into a safe, standardized JSON error payload.
     *
     * @return array<string, mixed>
     */
    public static function toErrorPayload(Throwable $e): array
    {
        if ($e instanceof self) {
            return Response::buildErrorPayload(
                $e->getMessage(),
                $e->getHttpStatus(),
                $e->getErrorCode(),
                $e->getFields()
            );
        }

        error_log(sprintf(
            '[SmartCampus][Unhandled] %s in %s:%d',
            $e->getMessage(),
            $e->getFile(),
            $e->getLine()
        ));

        return Response::buildErrorPayload(
            'An unexpected internal server error occurred.',
            500,
            'SERVICE_ERROR'
        );
    }

    public static function handle(Throwable $e): never
    {
        $payload = self::toErrorPayload($e);
        Response::error(
            (string) $payload['error'],
            (int) $payload['status'],
            (string) $payload['code'],
            is_array($payload['fields'] ?? null) ? $payload['fields'] : []
        );
    }

    public static function registerGlobalHandler(): void
    {
        set_exception_handler(static function (Throwable $e): void {
            self::handle($e);
        });
    }
}

