<?php

namespace App\Models;

use App\Enums\ExamStatus;
use App\Models\Concerns\HasPublicId;
use Database\Factories\ExamFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $public_id
 * @property string $slug
 * @property ExamStatus $status
 * @property int|null $current_version_id
 * @property Carbon|null $available_from
 * @property Carbon|null $available_until
 * @property bool $hard_cutoff
 * @property int $max_attempts
 * @property Carbon|null $closed_at
 * @property Carbon|null $archived_at
 * @property int $created_by
 * @property Carbon $created_at
 * @property Carbon $updated_at
 */
class Exam extends Model
{
    /** @use HasFactory<ExamFactory> */
    use HasFactory, HasPublicId;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'slug',
        'available_from',
        'available_until',
        'hard_cutoff',
        'max_attempts',
        'created_by',
    ];

    /**
     * @var list<string>
     */
    protected $hidden = ['id'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'status' => ExamStatus::class,
            'available_from' => 'datetime',
            'available_until' => 'datetime',
            'hard_cutoff' => 'boolean',
            'max_attempts' => 'integer',
            'closed_at' => 'datetime',
            'archived_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<ExamVersion, $this>
     */
    public function currentVersion(): BelongsTo
    {
        return $this->belongsTo(ExamVersion::class, 'current_version_id');
    }

    /**
     * @return HasMany<ExamVersion, $this>
     */
    public function versions(): HasMany
    {
        return $this->hasMany(ExamVersion::class, 'exam_id')->orderByDesc('version_number');
    }

    /**
     * @return HasMany<ExamAttempt, $this>
     */
    public function attempts(): HasMany
    {
        return $this->hasMany(ExamAttempt::class, 'exam_id');
    }

    /**
     * @return HasMany<Result, $this>
     */
    public function results(): HasMany
    {
        return $this->hasMany(Result::class, 'exam_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
