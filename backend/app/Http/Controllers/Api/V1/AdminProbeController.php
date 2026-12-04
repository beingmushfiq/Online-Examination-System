<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Phase 1 authorization verification endpoints (expanded into full Admin Studio API in Phase 2).
 */
final class AdminProbeController
{
    public function status(Request $request): JsonResponse
    {
        return ApiResponse::success([
            'workspace' => 'admin_studio',
            'phase' => 1,
        ], 'Admin access verified.', request: $request);
    }

    public function sudoCheck(Request $request): JsonResponse
    {
        return ApiResponse::success([
            'sudo_verified' => true,
        ], 'Admin elevated access verified.', request: $request);
    }
}
