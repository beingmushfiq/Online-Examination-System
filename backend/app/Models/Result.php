<?php

namespace App\Models;

use App\Enums\ResultVisibility;
use App\Exceptions\ImmutableResultException;
use App\Models\Concerns\HasPublicId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $public_id
 * @property int $attempt_id
 * @property int $user_id
 * @property int $exam_id
 * @property int $exam_version_id
 * @property string $score
 * @property string $total_marks
 * @property string $percentage
 * @property bool $passed
 * @property int $correct_count
 * @property int $incorrect_count
 * @property int $unanswered_count
 * @property Carbon $submitted_at
 * @property ResultVisibility $visibility
 * @property Carbon|null $released_at
 * @property int|null $released_by
 * @property string|null $visibility_reason
 * @property Carbon $created_at
 * @property Carbon $updated_at
 */
class Result extends Model
{
    use HasPublicId;

    /**
     * Score columns are immutable once finalized; only visibility metadata can transition.
     *
     * @var list<string>
     */
    private const IMMUTABLE_FIELDS = [
        'attempt_id',
        'user_id',
        'exam_id',
        'exam_version_id',
        'score',
        'total_marks',
        'percentage',
        'passed',
        'correct_count',
        'incorrect_count',
        'unanswered_count',
        'submitted_at',
    ];

    /**
     * @var list<string>
     */
    protected $fillable = [];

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
            'score' => 'decimal:2',
            'total_marks' => 'decimal:2',
            'percentage' => 'decimal:2',
            'passed' => 'boolean',
            'correct_count' => 'integer',
            'incorrect_count' => 'integer',
            'unanswered_count' => 'integer',
            'submitted_at' => 'datetime',
            'visibility' => ResultVisibility::class,
            'released_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::updating(function (self $result): void {
            foreach (self::IMMUTABLE_FIELDS as $field) {
                if ($result->isDirty($field)) {
                    throw new ImmutableResultException("Finalized result field '{$field}' is immutable.");
                }
            }
        });

        static::deleting(function (): never {
            throw new ImmutableResultException('Finalized results cannot be deleted.');
        });
    }

    /**
     * @return BelongsTo<ExamAttempt, $this>
     */
    public function attempt(): BelongsTo
    {
        return $this->belongsTo(ExamAttempt::class, 'attempt_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /**
     * @return BelongsTo<Exam, $this>
     */
    public function exam(): BelongsTo
    {
        return $this->belongsTo(Exam::class, 'exam_id');
    }

    /**
     * @return BelongsTo<ExamVersion, $this>
     */
    public function version(): BelongsTo
    {
        return $this->belongsTo(ExamVersion::class, 'exam_version_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function releaser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'released_by');
    }
}
