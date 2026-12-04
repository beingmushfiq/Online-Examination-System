<?php

namespace App\Models;

use App\Enums\ExamVersionStatus;
use App\Enums\ResultReleasePolicy;
use App\Exceptions\ImmutableVersionException;
use App\Models\Concerns\HasPublicId;
use Database\Factories\ExamVersionFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $public_id
 * @property int $exam_id
 * @property int $version_number
 * @property ExamVersionStatus $status
 * @property string $title
 * @property string|null $description
 * @property string|null $instructions
 * @property int $duration_minutes
 * @property string $total_marks
 * @property string $pass_marks
 * @property bool $shuffle_questions
 * @property bool $shuffle_options
 * @property bool $negative_marking_enabled
 * @property bool $score_floor_zero
 * @property ResultReleasePolicy $result_release_policy
 * @property bool $show_score_after_submission
 * @property bool $show_correct_answers
 * @property Carbon|null $published_at
 * @property int|null $published_by
 * @property Carbon $created_at
 * @property Carbon $updated_at
 */
class ExamVersion extends Model
{
    /** @use HasFactory<ExamVersionFactory> */
    use HasFactory, HasPublicId;

    /**
     * Allows controlled lifecycle transition from published -> superseded inside ExamPublicationService.
     */
    public static bool $allowStatusSupersede = false;

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'status' => ExamVersionStatus::Draft->value,
    ];

    /**
     * @var list<string>
     */
    protected $fillable = [
        'exam_id',
        'version_number',
        'title',
        'description',
        'instructions',
        'duration_minutes',
        'total_marks',
        'pass_marks',
        'shuffle_questions',
        'shuffle_options',
        'negative_marking_enabled',
        'score_floor_zero',
        'result_release_policy',
        'show_score_after_submission',
        'show_correct_answers',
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
            'version_number' => 'integer',
            'status' => ExamVersionStatus::class,
            'duration_minutes' => 'integer',
            'total_marks' => 'decimal:2',
            'pass_marks' => 'decimal:2',
            'shuffle_questions' => 'boolean',
            'shuffle_options' => 'boolean',
            'negative_marking_enabled' => 'boolean',
            'score_floor_zero' => 'boolean',
            'result_release_policy' => ResultReleasePolicy::class,
            'show_score_after_submission' => 'boolean',
            'show_correct_answers' => 'boolean',
            'published_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::updating(function (self $version): void {
            $originalStatus = $version->getRawOriginal('status');
            $isOriginalDraft = $originalStatus === ExamVersionStatus::Draft->value;

            if ($isOriginalDraft) {
                return;
            }

            // Only allowed mutation on a published version is transitioning status -> superseded.
            if (
                self::$allowStatusSupersede
                && $originalStatus === ExamVersionStatus::Published->value
                && $version->status === ExamVersionStatus::Superseded
                && count($version->getDirty()) === 1
                && $version->isDirty('status')
            ) {
                return;
            }

            throw new ImmutableVersionException('Published or superseded exam versions are immutable.');
        });

        static::deleting(function (self $version): void {
            if ($version->status !== ExamVersionStatus::Draft) {
                throw new ImmutableVersionException('Published or superseded exam versions cannot be deleted.');
            }
        });
    }

    /**
     * @return BelongsTo<Exam, $this>
     */
    public function exam(): BelongsTo
    {
        return $this->belongsTo(Exam::class, 'exam_id');
    }

    /**
     * @return HasMany<ExamVersionQuestion, $this>
     */
    public function versionQuestions(): HasMany
    {
        return $this->hasMany(ExamVersionQuestion::class, 'exam_version_id')->orderBy('sort_order');
    }

    /**
     * @return HasMany<ExamAttempt, $this>
     */
    public function attempts(): HasMany
    {
        return $this->hasMany(ExamAttempt::class, 'exam_version_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function publisher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'published_by');
    }
}
