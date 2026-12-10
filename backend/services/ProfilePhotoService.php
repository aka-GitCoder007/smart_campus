<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;

/**
 * Secure Profile Photo Upload Service for Students and Faculty
 */
final class ProfilePhotoService
{
    private const MAX_BYTES = 2097152; // 2 MB
    private const ALLOWED_MIMES = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];

    /**
     * @param array<string, mixed> $fileEntry
     * @return array<string, string>
     */
    public function uploadForUser(string $userId, string $role, array $fileEntry): array
    {
        if (!in_array($role, ['student', 'faculty'], true)) {
            throw ApiException::forbidden('Only student and faculty profiles support photo uploads.');
        }

        $err = (int) ($fileEntry['error'] ?? UPLOAD_ERR_NO_FILE);
        if ($err === UPLOAD_ERR_INI_SIZE || $err === UPLOAD_ERR_FORM_SIZE) {
            throw ApiException::validation('Image file exceeds the 2 MB size limit.', ['photo' => 'File too large.']);
        }
        if ($err !== UPLOAD_ERR_OK) {
            throw ApiException::validation('Please select a valid image file to upload.', ['photo' => 'Upload failed.']);
        }

        $tmpPath = (string) ($fileEntry['tmp_name'] ?? '');
        $size = (int) ($fileEntry['size'] ?? 0);
        if ($tmpPath === '' || !is_uploaded_file($tmpPath)) {
            throw ApiException::validation('Invalid upload payload.', ['photo' => 'Invalid file.']);
        }
        if ($size <= 0 || $size > self::MAX_BYTES) {
            throw ApiException::validation('Image file must be 2 MB or smaller.', ['photo' => 'Max size is 2 MB.']);
        }

        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mime = $finfo ? (string) finfo_file($finfo, $tmpPath) : '';
        if ($finfo) {
            finfo_close($finfo);
        }

        if (!isset(self::ALLOWED_MIMES[$mime]) || @getimagesize($tmpPath) === false) {
            throw ApiException::validation('Only valid JPEG, PNG, and WebP images are allowed.', ['photo' => 'Unsupported image format.']);
        }

        $ext = self::ALLOWED_MIMES[$mime];
        $filename = $role . '_' . bin2hex(random_bytes(16)) . '.' . $ext;

        $uploadDir = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'profiles';
        if (!is_dir($uploadDir) && !@mkdir($uploadDir, 0755, true)) {
            throw new ApiException('Unable to prepare upload storage.', 500, 'UPLOAD_STORAGE_ERROR');
        }

        $destPath = $uploadDir . DIRECTORY_SEPARATOR . $filename;
        if (!@move_uploaded_file($tmpPath, $destPath)) {
            throw new ApiException('Unable to save uploaded image.', 500, 'UPLOAD_SAVE_ERROR');
        }

        $table = $role === 'student' ? 'students' : 'faculty';
        $pdo = Database::getConnection();

        $sel = $pdo->prepare("SELECT id, profile_photo FROM {$table} WHERE user_id = :uid LIMIT 1");
        $sel->execute([':uid' => $userId]);
        $row = $sel->fetch();
        if (!$row) {
            @unlink($destPath);
            throw ApiException::notFound(ucfirst($role) . ' profile not found.');
        }

        $relativePath = './uploads/profiles/' . $filename;
        $upd = $pdo->prepare("UPDATE {$table} SET profile_photo = :photo WHERE id = :id");
        $upd->execute([':photo' => $relativePath, ':id' => $row['id']]);

        $oldPhoto = (string) ($row['profile_photo'] ?? '');
        if ($oldPhoto !== '' && str_starts_with($oldPhoto, './uploads/profiles/')) {
            $oldName = basename($oldPhoto);
            $oldFull = $uploadDir . DIRECTORY_SEPARATOR . $oldName;
            if ($oldName !== $filename && is_file($oldFull)) {
                @unlink($oldFull);
            }
        }

        return ['profilePhoto' => $relativePath];
    }
}

