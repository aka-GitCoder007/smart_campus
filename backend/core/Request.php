<?php

declare(strict_types=1);

namespace SmartCampus\Core;

/**
 * HTTP Request Abstraction
 * Normalizes method, URI path, query parameters, headers, and JSON body.
 */
final class Request
{
    private string $method;
    private string $path;
    /** @var array<string, string> */
    private array $query;
    /** @var array<string, mixed> */
    private array $body;
    /** @var array<string, string> */
    private array $headers;
    /** @var array<string, string> */
    private array $routeParams = [];
    private string $clientIp;

    /**
     * @param array<string, string> $query
     * @param array<string, mixed> $body
     * @param array<string, string> $headers
     */
    public function __construct(
        string $method,
        string $path,
        array $query = [],
        array $body = [],
        array $headers = [],
        string $clientIp = '127.0.0.1'
    ) {
        $this->method = strtoupper($method);
        $this->path = self::normalizePath($path);
        $this->query = $query;
        $this->body = $body;
        $this->headers = array_change_key_case($headers, CASE_LOWER);
        $this->clientIp = $clientIp;
    }

    public static function fromGlobals(): self
    {
        $method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
        $rawUri = (string) ($_SERVER['REQUEST_URI'] ?? '/');
        $parsedPath = (string) (parse_url($rawUri, PHP_URL_PATH) ?: '/');

        // Strip script directory prefix if hosted under a subdirectory (Apache /index.php)
        $scriptName = str_replace('\\', '/', (string) ($_SERVER['SCRIPT_NAME'] ?? ''));
        $scriptDir = str_ends_with($scriptName, '/index.php') ? dirname($scriptName) : '';
        if ($scriptDir !== '' && $scriptDir !== '/' && $scriptDir !== '.' && str_starts_with($parsedPath, $scriptDir)) {
            $parsedPath = substr($parsedPath, strlen($scriptDir)) ?: '/';
        }

        // Ensure /api prefix normalization
        if (!str_starts_with($parsedPath, '/api')) {
            $parsedPath = '/api' . ($parsedPath === '/' ? '' : $parsedPath);
        }

        $headers = [];
        foreach ($_SERVER as $key => $value) {
            if (str_starts_with($key, 'HTTP_')) {
                $headerName = strtolower(str_replace('_', '-', substr($key, 5)));
                $headers[$headerName] = (string) $value;
            } elseif (in_array($key, ['CONTENT_TYPE', 'CONTENT_LENGTH'], true)) {
                $headerName = strtolower(str_replace('_', '-', $key));
                $headers[$headerName] = (string) $value;
            }
        }

        $body = [];
        if (in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
            $rawInput = file_get_contents('php://input');
            if ($rawInput !== false && trim($rawInput) !== '') {
                $decoded = json_decode($rawInput, true);
                if (json_last_error() !== JSON_ERROR_NONE || !is_array($decoded)) {
                    throw ApiException::badRequest('Malformed JSON request body.');
                }
                $body = $decoded;
            } elseif (!empty($_POST)) {
                $body = $_POST;
            }
        }

        $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '127.0.0.1');

        return new self($method, $parsedPath, $_GET, $body, $headers, $ip);
    }

    public static function normalizePath(string $path): string
    {
        $clean = '/' . trim($path, '/');
        return $clean === '/' ? '/' : rtrim($clean, '/');
    }

    public function getMethod(): string
    {
        return $this->method;
    }

    public function getPath(): string
    {
        return $this->path;
    }

    /**
     * @return array<string, string>
     */
    public function getQuery(): array
    {
        return $this->query;
    }

    public function query(string $key, ?string $default = null): ?string
    {
        return isset($this->query[$key]) ? (string) $this->query[$key] : $default;
    }

    /**
     * @return array<string, mixed>
     */
    public function getBody(): array
    {
        return $this->body;
    }

    public function input(string $key, mixed $default = null): mixed
    {
        return array_key_exists($key, $this->body) ? $this->body[$key] : $default;
    }

    public function getHeader(string $name): ?string
    {
        $lower = strtolower($name);
        return $this->headers[$lower] ?? null;
    }

    public function getClientIp(): string
    {
        return $this->clientIp;
    }

    /**
     * @param array<string, string> $params
     */
    public function setRouteParams(array $params): void
    {
        $this->routeParams = $params;
    }

    public function param(string $key, ?string $default = null): ?string
    {
        return $this->routeParams[$key] ?? $default;
    }
}

