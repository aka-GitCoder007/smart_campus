<?php

declare(strict_types=1);

namespace SmartCampus\Core;

/**
 * Declarative HTTP Router with 404 & 405 Support and Middleware Pipeline
 */
final class Router
{
    /** @var array<int, array{method: string, pattern: string, regex: string, handler: callable, middleware: array<int, callable>}> */
    private array $routes = [];

    /**
     * @param array<int, callable> $middleware
     */
    public function add(string $method, string $path, callable $handler, array $middleware = []): void
    {
        $normalized = Request::normalizePath($path);
        $regex = preg_replace('/\{([a-zA-Z_][a-zA-Z0-9_]*)\}/', '(?P<$1>[^/]+)', $normalized);
        $this->routes[] = [
            'method' => strtoupper($method),
            'pattern' => $normalized,
            'regex' => '#^' . $regex . '$#',
            'handler' => $handler,
            'middleware' => $middleware,
        ];
    }

    /**
     * @param array<int, callable> $middleware
     */
    public function get(string $path, callable $handler, array $middleware = []): void
    {
        $this->add('GET', $path, $handler, $middleware);
    }

    /**
     * @param array<int, callable> $middleware
     */
    public function post(string $path, callable $handler, array $middleware = []): void
    {
        $this->add('POST', $path, $handler, $middleware);
    }

    /**
     * @param array<int, callable> $middleware
     */
    public function put(string $path, callable $handler, array $middleware = []): void
    {
        $this->add('PUT', $path, $handler, $middleware);
    }

    /**
     * @param array<int, callable> $middleware
     */
    public function patch(string $path, callable $handler, array $middleware = []): void
    {
        $this->add('PATCH', $path, $handler, $middleware);
    }

    /**
     * @param array<int, callable> $middleware
     */
    public function delete(string $path, callable $handler, array $middleware = []): void
    {
        $this->add('DELETE', $path, $handler, $middleware);
    }

    /**
     * Dispatches the request and returns ['status' => int, 'message' => string, 'data' => mixed].
     *
     * @return array{status: int, message: string, data: mixed}
     */
    public function dispatch(Request $request): array
    {
        $path = $request->getPath();
        $method = $request->getMethod();

        $matchedPathMethods = [];
        foreach ($this->routes as $route) {
            if (preg_match($route['regex'], $path, $matches)) {
                $matchedPathMethods[] = $route['method'];
                if ($route['method'] === $method) {
                    $params = [];
                    foreach ($matches as $k => $v) {
                        if (is_string($k)) {
                            $params[$k] = $v;
                        }
                    }
                    $request->setRouteParams($params);

                    foreach ($route['middleware'] as $mw) {
                        $mw($request);
                    }

                    $result = ($route['handler'])($request);
                    if (is_array($result) && array_key_exists('data', $result) && array_key_exists('status', $result)) {
                        return [
                            'status' => (int) $result['status'],
                            'message' => (string) ($result['message'] ?? 'OK'),
                            'data' => $result['data'],
                        ];
                    }

                    return [
                        'status' => 200,
                        'message' => 'OK',
                        'data' => $result,
                    ];
                }
            }
        }

        if (!empty($matchedPathMethods)) {
            $allowed = implode(', ', array_unique($matchedPathMethods));
            throw new ApiException(
                sprintf('Method %s is not allowed for this endpoint. Allowed: %s.', $method, $allowed),
                405,
                'METHOD_NOT_ALLOWED'
            );
        }

        throw ApiException::notFound(sprintf('Endpoint "%s" was not found.', $path));
    }
}

