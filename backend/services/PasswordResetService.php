<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;
use SmartCampus\Middleware\RateLimitMiddleware;
use Throwable;

/**
 * Password Reset Lifecycle Service
 * Generates SHA-256 hashed single-use expiring tokens in password_resets.
 */
final class PasswordResetService
{
    /**
     * @return array{message: string}
     */
    public function requestReset(string $email, string $clientIp): array
    {
        $cleanEmail = trim($email);
        if ($cleanEmail === '' || filter_var($cleanEmail, FILTER_VALIDATE_EMAIL) === false) {
            throw ApiException::validation('Please enter a valid email address.', ['email' => 'Invalid email format.']);
        }

        /** @var array<string, mixed> $sec */
        $sec = require dirname(__DIR__) . '/config/security.php';
        $rl = $sec['rate_limit'];
        $ttlMinutes = max(5, (int) $sec['password_reset']['ttl_minutes']);

        RateLimitMiddleware::check(
            'forgot_password',
            $clientIp . '|' . strtolower($cleanEmail),
            (int) $rl['recovery_max_attempts'],
            (int) $rl['window_seconds']
        );

        $pdo = Database::getConnection();
        $stmt = $pdo->prepare(
            'SELECT id, email, status FROM users WHERE LOWER(email) = LOWER(:email) LIMIT 1'
        );
        $stmt->execute([':email' => $cleanEmail]);
        $user = $stmt->fetch();

        if ($user && in_array($user['status'], ['Active', 'Provisional'], true)) {
            $rawToken = bin2hex(random_bytes(32));
            $tokenHash = hash('sha256', $rawToken);

            $pdo->beginTransaction();
            try {
                // Invalidate any prior unused tokens for this user
                $invalidate = $pdo->prepare(
                    'UPDATE password_resets SET used_at = UTC_TIMESTAMP() WHERE user_id = :uid AND used_at IS NULL'
                );
                $invalidate->execute([':uid' => $user['id']]);

                $insert = $pdo->prepare(
                    'INSERT INTO password_resets (user_id, token_hash, expires_at)
                     VALUES (:uid, :hash, DATE_ADD(UTC_TIMESTAMP(), INTERVAL :ttl MINUTE))'
                );
                $insert->bindValue(':uid', $user['id']);
                $insert->bindValue(':hash', $tokenHash);
                $insert->bindValue(':ttl', $ttlMinutes, \PDO::PARAM_INT);
                $insert->execute();

                $pdo->commit();
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $e;
            }

            $appUrl = rtrim((string) ($_ENV['APP_URL'] ?? getenv('APP_URL') ?: 'http://localhost/smartcampus'), '/');
            $resetUrl = $appUrl . '/#/auth/reset-password?token=' . urlencode($rawToken);
            $sent = $this->sendResetEmail((string) $user['email'], $resetUrl, $ttlMinutes);

            $logDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'logs';
            if (!is_dir($logDir)) {
                @mkdir($logDir, 0750, true);
            }
            @file_put_contents(
                $logDir . DIRECTORY_SEPARATOR . 'password_reset_mail.log',
                sprintf("[%s] Reset requested for user=%s email=%s smtp_sent=%s\n", gmdate('c'), $user['id'], $user['email'], $sent ? 'yes' : 'no'),
                FILE_APPEND | LOCK_EX
            );
        }

        // Generic response prevents account enumeration
        return [
            'message' => 'If an account matches this email, recovery instructions have been sent.',
        ];
    }

    /**
     * @return array{reset: bool}
     */
    public function resetPassword(string $rawToken, string $newPassword): array
    {
        $cleanToken = trim($rawToken);
        if ($cleanToken === '') {
            throw ApiException::validation('Reset token is required.', ['token' => 'Reset token is required.']);
        }

        if (strlen($newPassword) < 8) {
            throw ApiException::validation(
                'Password must be at least 8 characters.',
                ['password' => 'Minimum 8 characters required.']
            );
        }

        $tokenHash = hash('sha256', $cleanToken);
        $pdo = Database::getConnection();

        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare(
                'SELECT pr.id, pr.user_id
                 FROM password_resets pr
                 INNER JOIN users u ON u.id = pr.user_id
                 WHERE pr.token_hash = :hash
                   AND pr.used_at IS NULL
                   AND pr.expires_at > UTC_TIMESTAMP()
                   AND u.status IN (\'Active\', \'Provisional\')
                 LIMIT 1
                 FOR UPDATE'
            );
            $stmt->execute([':hash' => $tokenHash]);
            $row = $stmt->fetch();

            if (!$row) {
                $pdo->rollBack();
                throw ApiException::validation(
                    'Password reset token is invalid or has expired.',
                    [],
                    'INVALID_OR_EXPIRED_TOKEN'
                );
            }

            $newHash = password_hash($newPassword, PASSWORD_DEFAULT);
            $updUser = $pdo->prepare('UPDATE users SET password_hash = :hash WHERE id = :uid');
            $updUser->execute([
                ':hash' => $newHash,
                ':uid' => $row['user_id'],
            ]);

            $updReset = $pdo->prepare('UPDATE password_resets SET used_at = UTC_TIMESTAMP() WHERE id = :id');
            $updReset->execute([':id' => $row['id']]);

            $pdo->commit();
        } catch (ApiException $e) {
            throw $e;
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return ['reset' => true];
    }

    private function sendResetEmail(string $toEmail, string $resetUrl, int $ttlMinutes): bool
    {
        $host = trim((string) ($_ENV['SMTP_HOST'] ?? getenv('SMTP_HOST') ?: ''));
        $port = (int) ($_ENV['SMTP_PORT'] ?? getenv('SMTP_PORT') ?: 587);
        $user = trim((string) ($_ENV['SMTP_USER'] ?? getenv('SMTP_USER') ?: ''));
        $pass = (string) ($_ENV['SMTP_PASS'] ?? getenv('SMTP_PASS') ?: '');
        $from = trim((string) ($_ENV['MAIL_FROM'] ?? getenv('MAIL_FROM') ?: $user));

        if ($host === '' || $user === '' || $pass === '' || $from === '') {
            error_log('[SmartCampus PasswordReset] SMTP not configured; reset email not sent.');
            return false;
        }

        $sock = @fsockopen($host, $port, $errno, $errstr, 10);
        if (!$sock) {
            error_log(sprintf('[SmartCampus PasswordReset] SMTP connect failed: %s (%d)', $errstr, $errno));
            return false;
        }

        $read = static function () use ($sock): string {
            $out = '';
            while (($line = fgets($sock, 515)) !== false) {
                $out .= $line;
                if (isset($line[3]) && $line[3] === ' ') {
                    break;
                }
            }
            return $out;
        };
        $cmd = static function (string $c) use ($sock, $read): string {
            fwrite($sock, $c . "\r\n");
            return $read();
        };

        try {
            $read();
            $cmd('EHLO localhost');
            if ($port === 587) {
                $cmd('STARTTLS');
                @stream_socket_enable_crypto($sock, true, STREAM_CRYPTO_METHOD_TLS_CLIENT);
                $cmd('EHLO localhost');
            }
            $cmd('AUTH LOGIN');
            $cmd(base64_encode($user));
            $authRes = $cmd(base64_encode($pass));
            if (!str_starts_with($authRes, '235')) {
                fclose($sock);
                error_log('[SmartCampus PasswordReset] SMTP authentication failed.');
                return false;
            }
            $cmd("MAIL FROM:<{$from}>");
            $cmd("RCPT TO:<{$toEmail}>");
            $cmd('DATA');

            $body = "Subject: Smart Campus Password Reset\r\n"
                . "From: Smart Campus <{$from}>\r\n"
                . "To: <{$toEmail}>\r\n"
                . "Content-Type: text/plain; charset=UTF-8\r\n\r\n"
                . "You requested a password reset for your Smart Campus account.\r\n\r\n"
                . "Open this link within {$ttlMinutes} minutes:\r\n{$resetUrl}\r\n\r\n"
                . "If you did not request this, you can safely ignore this email.\r\n.";
            $dataRes = $cmd($body);
            $cmd('QUIT');
            fclose($sock);
            return str_starts_with($dataRes, '250');
        } catch (Throwable $e) {
            @fclose($sock);
            error_log('[SmartCampus PasswordReset] SMTP send error.');
            return false;
        }
    }
}

