<?php

namespace App\Models;

use App\Enums\Difficulty;
use App\Enums\ExamVersionStatus;
use App\Exceptions\ImmutableVersionException;
use App\Models\Concerns\HasPublicId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $public_id
 * @property int $exam_version_id
 * @property int $question_id
 * @property int $sort_order
 * @property string $marks
 * @property string $negative_marks
 * @property string|null $question_text_snapshot
 * @property string|null $option_a_snapshot
 * @property string|null $option_b_snapshot
 * @property string|null $option_c_snapshot
 * @property string|null $option_d_snapshot
 * @property string|null $correct_answer_snapshot
 * @property string|null $explanation_snapshot
 * @property string|null $category_name_snapshot
 * @property Difficulty|null $difficulty_snapshot
 * @property Carbon $created_at
 * @property Carbon $updated_at
 */
class ExamVersionQuestion extends Model
{
    use HasPublicId;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'exam_version_id',
        'question_id',
        'sort_order',
        'marks',
        'negative_marks',
    ];

    /**
     * @var list<string>
     */
    protected $hidden = [
        'id',
        'correct_answer_snapshot',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'sort_order' => 'integer',
            'marks' => 'decimal:2',
            'negative_marks' => 'decimal:2',
            'difficulty_snapshot' => Difficulty::class,
        ];
    }

    protected static function booted(): void
    {
        static::updating(function (self $item): void {
            if ($item->examVersion !== null && $item->examVersion->status !== ExamVersionStatus::Draft) {
                throw new ImmutableVersionException('Cannot modify questions on a published or superseded exam version.');
            }
        });

        static::deleting(function (self $item): void {
            if ($item->examVersion !== null && $item->examVersion->status !== ExamVersionStatus::Draft) {
                throw new ImmutableVersionException('Cannot remove questions from a published or superseded exam version.');
            }
        });
    }

    /**
     * @return BelongsTo<ExamVersion, $this>
     */
    public function examVersion(): BelongsTo
    {
        return $this->belongsTo(ExamVersion::class, 'exam_version_id');
    }

    /**
     * @return BelongsTo<Question, $this>
     */
    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class, 'question_id');
    }
}
