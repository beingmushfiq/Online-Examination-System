<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Redis;
use Throwable;

final class HealthController
{
    public function live(Request $request): JsonResponse
    {
        return ApiResponse::success(['status' => 'ok'], 'Service is alive.', request: $request);
    }

    public function ready(Request $request): JsonResponse
    {
        $dbOk = false;
        $redisOk = false;

        try {
            DB::select('SELECT 1');
            $dbOk = true;
        } catch (Throwable) {
            $dbOk = false;
        }

        try {
            $pong = Redis::connection()->ping();
            $redisOk = $pong !== false && $pong !== null;
        } catch (Throwable) {
            $redisOk = false;
        }

        if (! $dbOk || ! $redisOk) {
            return ApiResponse::error(
                'Service dependencies are unavailable.',
                'SERVICE_UNAVAILABLE',
                503,
                request: $request,
            );
        }

        return ApiResponse::success(
            ['status' => 'ready'],
            'Service is ready.',
            request: $request,
        );
    }
}
