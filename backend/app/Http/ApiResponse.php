<?php

namespace App\Http;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class ApiResponse
{
    /**
     * @param  array<string, mixed>  $extraMeta
     */
    public static function success(
        mixed $data = null,
        string $message = 'Operation completed.',
        int $status = 200,
        array $extraMeta = [],
        ?Request $request = null,
    ): JsonResponse {
        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $data,
            'meta' => self::meta($request, $extraMeta),
        ], $status);
    }

    /**
     * @param  array<string, list<string>>|null  $errors
     * @param  array<string, mixed>  $extraMeta
     */
    public static function error(
        string $message,
        string $code,
        int $status = 400,
        ?array $errors = null,
        array $extraMeta = [],
        ?Request $request = null,
    ): JsonResponse {
        $payload = [
            'success' => false,
            'message' => $message,
            'code' => $code,
            'meta' => self::meta($request, $extraMeta),
        ];

        if ($errors !== null && $errors !== []) {
            $payload['errors'] = $errors;
        }

        return response()->json($payload, $status);
    }

    /**
     * @param  array<string, mixed>  $extraMeta
     * @return array<string, mixed>
     */
    private static function meta(?Request $request, array $extraMeta): array
    {
        $req = $request ?? request();
        $requestId = $req->attributes->get('request_id');

        return array_merge([
            'request_id' => is_string($requestId) ? $requestId : null,
            'server_time' => now('UTC')->toIso8601ZuluString('microsecond'),
        ], $extraMeta);
    }
}
