<?php

namespace App\Http\Middleware;

use App\Http\ApiResponse;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

final class EnforceIdempotencyKey
{
    private const HEADER_NAME = 'Idempotency-Key';

    private const CACHE_TTL_SECONDS = 86_400;

    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->headers->has(self::HEADER_NAME)) {
            return $next($request);
        }

        $rawKey = $request->header(self::HEADER_NAME);
        $key = is_string($rawKey) ? trim($rawKey) : '';

        if ($key === '' || preg_match('/^[A-Za-z0-9._:-]{1,128}$/', $key) !== 1) {
            return ApiResponse::error(
                'Idempotency-Key header must contain 1 to 128 URL-safe characters.',
                'VALIDATION_FAILED',
                422,
                ['Idempotency-Key' => ['Idempotency-Key header format is invalid.']],
                request: $request,
            );
        }

        $fingerprint = $this->computePayloadFingerprint($request);
        $cacheKey = $this->cacheKey($request, $key);

        /** @var mixed $cached */
        $cached = Cache::get($cacheKey);
        if (is_array($cached)) {
            return $this->replayOrConflict($cached, $fingerprint, $request);
        }

        $lock = Cache::lock($cacheKey.':lock', 10);
        if (! $lock->get()) {
            return ApiResponse::error(
                'A request with this Idempotency-Key is already in progress.',
                'REQUEST_IN_PROGRESS',
                409,
                request: $request,
            );
        }

        try {
            /** @var mixed $secondCheck */
            $secondCheck = Cache::get($cacheKey);
            if (is_array($secondCheck)) {
                return $this->replayOrConflict($secondCheck, $fingerprint, $request);
            }

            $response = $next($request);

            $status = $response->getStatusCode();
            $contentType = (string) $response->headers->get('Content-Type', '');
            if ($status < 500 && str_contains(strtolower($contentType), 'json')) {
                /** @var mixed $decoded */
                $decoded = json_decode((string) $response->getContent(), true);
                if (is_array($decoded)) {
                    Cache::put($cacheKey, [
                        'payload_hash' => $fingerprint,
                        'status' => $status,
                        'body' => $decoded,
                    ], self::CACHE_TTL_SECONDS);
                }
            }

            return $response;
        } finally {
            $lock->release();
        }
    }

    private function cacheKey(Request $request, string $idempotencyKey): string
    {
        /** @var User|null $user */
        $user = $request->user();
        $actorScope = $user !== null ? 'user:'.$user->public_id : 'ip:'.(string) $request->ip();

        return 'oes:idempotency:'.hash(
            'sha256',
            $actorScope.'|'.strtoupper($request->method()).'|'.ltrim($request->path(), '/').'|'.$idempotencyKey,
        );
    }

    private function computePayloadFingerprint(Request $request): string
    {
        $rawBody = $request->getContent();
        if ($rawBody !== '') {
            return hash('sha256', $rawBody);
        }

        $fileFingerprints = [];
        foreach ($request->allFiles() as $field => $uploaded) {
            if ($uploaded instanceof UploadedFile) {
                $realPath = $uploaded->getRealPath();
                $fileFingerprints[$field] = [
                    'name' => $uploaded->getClientOriginalName(),
                    'size' => $uploaded->getSize(),
                    'sha256' => is_string($realPath) && $realPath !== '' ? hash_file('sha256', $realPath) : null,
                ];
            }
        }

        return hash(
            'sha256',
            json_encode([
                'post' => $request->post(),
                'files' => $fileFingerprints,
            ], JSON_THROW_ON_ERROR),
        );
    }

    /**
     * @param  array<string, mixed>  $cached
     */
    private function replayOrConflict(array $cached, string $fingerprint, Request $request): Response
    {
        $storedHash = is_string($cached['payload_hash'] ?? null) ? $cached['payload_hash'] : '';
        if ($storedHash === '' || ! hash_equals($storedHash, $fingerprint)) {
            return ApiResponse::error(
                'Idempotency-Key cannot be reused with a different request payload.',
                'IDEMPOTENCY_CONFLICT',
                409,
                request: $request,
            );
        }

        $status = is_int($cached['status'] ?? null) ? $cached['status'] : 200;
        /** @var array<string, mixed> $body */
        $body = is_array($cached['body'] ?? null) ? $cached['body'] : [];

        return response()
            ->json($body, $status)
            ->header('X-Idempotent-Replay', 'true');
    }
}
