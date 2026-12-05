<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Domain\Questions\CategoryService;
use App\Http\ApiResponse;
use App\Http\Requests\Admin\StoreCategoryRequest;
use App\Http\Requests\Admin\UpdateCategoryRequest;
use App\Http\Resources\Admin\AdminCategoryResource;
use App\Models\Category;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

final class AdminCategoryController
{
    public function __construct(
        private readonly CategoryService $categoryService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        Gate::authorize('manageAny', Category::class);

        $categories = Category::query()
            ->withCount('questions')
            ->orderBy('name')
            ->get();

        return ApiResponse::success(
            ['categories' => AdminCategoryResource::collection($categories)->resolve($request)],
            'Categories retrieved.',
            request: $request,
        );
    }

    public function store(StoreCategoryRequest $request): JsonResponse
    {
        Gate::authorize('manageAny', Category::class);

        /** @var User $actor */
        $actor = $request->user();
        /** @var array{name: string, description?: string|null} $validated */
        $validated = $request->validated();

        $category = $this->categoryService->create($validated, $actor);

        return ApiResponse::success(
            ['category' => (new AdminCategoryResource($category))->resolve($request)],
            'Category created.',
            201,
            request: $request,
        );
    }

    public function update(UpdateCategoryRequest $request, Category $category): JsonResponse
    {
        Gate::authorize('manage', $category);

        /** @var User $actor */
        $actor = $request->user();
        /** @var array{name?: string, description?: string|null} $validated */
        $validated = $request->validated();

        $updated = $this->categoryService->update($category, $validated, $actor);

        return ApiResponse::success(
            ['category' => (new AdminCategoryResource($updated))->resolve($request)],
            'Category updated.',
            request: $request,
        );
    }

    public function destroy(Request $request, Category $category): JsonResponse
    {
        Gate::authorize('manage', $category);

        /** @var User $actor */
        $actor = $request->user();
        $this->categoryService->delete($category, $actor);

        return ApiResponse::success(null, 'Category deleted.', request: $request);
    }
}
