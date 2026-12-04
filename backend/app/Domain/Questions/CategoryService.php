<?php

namespace App\Domain\Questions;

use App\Domain\Audit\AuditLogger;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Exceptions\DomainException;
use App\Models\Category;
use App\Models\User;
use Illuminate\Support\Str;

final class CategoryService
{
    public function __construct(
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * @param  array{name: string, description?: string|null}  $data
     */
    public function create(array $data, User $actor): Category
    {
        $slug = $this->uniqueSlug($data['name']);
        $category = Category::create([
            'name' => trim($data['name']),
            'slug' => $slug,
            'description' => $data['description'] ?? null,
        ]);

        $this->auditLogger->record(
            AuditAction::CategoryCreated,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'category',
            targetPublicId: $category->public_id,
        );

        return $category;
    }

    /**
     * @param  array{name?: string, description?: string|null}  $data
     */
    public function update(Category $category, array $data, User $actor): Category
    {
        $updates = [];
        if (isset($data['name']) && trim($data['name']) !== $category->name) {
            $updates['name'] = trim($data['name']);
            $updates['slug'] = $this->uniqueSlug($data['name'], $category->id);
        }
        if (array_key_exists('description', $data)) {
            $updates['description'] = $data['description'];
        }

        if ($updates !== []) {
            $category->update($updates);
            $this->auditLogger->record(
                AuditAction::CategoryUpdated,
                AuditOutcome::Success,
                actor: $actor,
                targetType: 'category',
                targetPublicId: $category->public_id,
            );
        }

        return $category->fresh() ?? $category;
    }

    public function delete(Category $category, User $actor): void
    {
        if ($category->questions()->exists()) {
            throw new DomainException(
                'Cannot delete a category that is still referenced by questions.',
                'INVALID_STATE_TRANSITION',
                409,
            );
        }

        $publicId = $category->public_id;
        $category->delete();

        $this->auditLogger->record(
            AuditAction::CategoryDeleted,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'category',
            targetPublicId: $publicId,
        );
    }

    private function uniqueSlug(string $name, ?int $ignoreId = null): string
    {
        $base = Str::slug($name);
        $base = $base !== '' ? $base : 'category';
        $slug = $base;
        $suffix = 2;

        while (
            Category::query()
                ->where('slug', $slug)
                ->when($ignoreId !== null, fn ($q) => $q->where('id', '!=', $ignoreId))
                ->exists()
        ) {
            $slug = "{$base}-{$suffix}";
            $suffix++;
        }

        return $slug;
    }
}
