<?php

namespace App\Http\Resources\Admin;

use App\Models\Category;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Category
 */
final class AdminCategoryResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var Category $category */
        $category = $this->resource;

        return [
            'id' => $category->public_id,
            'name' => $category->name,
            'slug' => $category->slug,
            'description' => $category->description,
            'questions_count' => $this->whenCounted('questions'),
            'archived_at' => $category->archived_at?->toIso8601ZuluString(),
            'created_at' => $category->created_at->toIso8601ZuluString(),
        ];
    }
}
