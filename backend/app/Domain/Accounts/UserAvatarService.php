<?php

namespace App\Domain\Accounts;

use App\Exceptions\DomainException;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

final class UserAvatarService
{
    private const DISK = 'local';

    private const MAX_SOURCE_DIMENSION = 6000;

    private const TARGET_SIZE = 512;

    /**
     * Validate, center-square crop/resize via GD (stripping EXIF/metadata), and store privately.
     */
    public function store(User $user, UploadedFile $file): User
    {
        $raw = $file->get();
        if ($raw === false || $raw === '') {
            throw new DomainException('Uploaded image file is empty or unreadable.', 'INVALID_AVATAR', 422);
        }

        $info = @getimagesizefromstring($raw);
        if ($info === false) {
            throw new DomainException('The uploaded file is not a valid image.', 'INVALID_AVATAR', 422);
        }

        [$width, $height, $type] = $info;
        if (! in_array($type, [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) {
            throw new DomainException('Only JPG, PNG, and WebP profile images are supported.', 'INVALID_AVATAR', 422);
        }
        if ($width <= 0 || $height <= 0 || $width > self::MAX_SOURCE_DIMENSION || $height > self::MAX_SOURCE_DIMENSION) {
            throw new DomainException('Image dimensions exceed safe upload bounds (max 6000px).', 'INVALID_AVATAR', 422);
        }

        $source = @imagecreatefromstring($raw);
        if ($source === false) {
            throw new DomainException('Unable to decode image content safely.', 'INVALID_AVATAR', 422);
        }

        $cropSize = min($width, $height);
        $srcX = (int) floor(($width - $cropSize) / 2);
        $srcY = (int) floor(($height - $cropSize) / 2);
        $destSize = min(self::TARGET_SIZE, $cropSize);

        $canvas = imagecreatetruecolor($destSize, $destSize);
        if ($canvas === false) {
            unset($source);
            throw new DomainException('Unable to allocate image buffer.', 'IMAGE_PROCESSING_FAILED', 500);
        }

        // Fill white background cleanly for PNG/WebP alpha channels before JPEG fallback or WebP output.
        $bg = imagecolorallocate($canvas, 255, 255, 255);
        if ($bg !== false) {
            imagefilledrectangle($canvas, 0, 0, $destSize, $destSize, $bg);
        }
        imagealphablending($canvas, true);
        imagesavealpha($canvas, true);

        imagecopyresampled($canvas, $source, 0, 0, $srcX, $srcY, $destSize, $destSize, $cropSize, $cropSize);

        ob_start();
        $extension = 'jpg';
        if (function_exists('imagewebp')) {
            imagewebp($canvas, null, 88);
            $extension = 'webp';
        } else {
            imagejpeg($canvas, null, 88);
        }
        $encoded = ob_get_clean();

        unset($canvas, $source);

        if (! is_string($encoded) || $encoded === '') {
            throw new DomainException('Unable to encode profile image.', 'IMAGE_PROCESSING_FAILED', 500);
        }

        $newPath = sprintf('avatars/%s.%s', $user->public_id, $extension);
        $previousPath = $user->avatar_path;

        Storage::disk(self::DISK)->put($newPath, $encoded);

        if ($previousPath !== null && $previousPath !== $newPath) {
            Storage::disk(self::DISK)->delete($previousPath);
        }

        $user->forceFill([
            'avatar_path' => $newPath,
            'avatar_updated_at' => now('UTC'),
        ])->save();

        return $user->fresh() ?? $user;
    }

    public function delete(User $user): User
    {
        if ($user->avatar_path !== null) {
            Storage::disk(self::DISK)->delete($user->avatar_path);
        }

        $user->forceFill([
            'avatar_path' => null,
            'avatar_updated_at' => null,
        ])->save();

        return $user->fresh() ?? $user;
    }

    public function serve(User $user): Response
    {
        if ($user->avatar_path === null || ! Storage::disk(self::DISK)->exists($user->avatar_path)) {
            throw new DomainException('Profile image not found.', 'NOT_FOUND', 404);
        }

        $bytes = Storage::disk(self::DISK)->get($user->avatar_path);
        if ($bytes === null) {
            throw new DomainException('Profile image not found.', 'NOT_FOUND', 404);
        }

        $mime = str_ends_with($user->avatar_path, '.webp') ? 'image/webp' : 'image/jpeg';

        return response($bytes, 200, [
            'Content-Type' => $mime,
            'Cache-Control' => 'private, max-age=86400',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
