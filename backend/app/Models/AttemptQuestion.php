<?php

namespace App\Models;

use App\Models\Concerns\HasPublicId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $public_id
 * @property int $attempt_id
 * @property int $exam_version_question_id
 * @property int $position
 * @property string $option_order
 * @property Carbon $created_at
 * @property Carbon $updated_at
 */
class AttemptQuestion extends Model
{
    use HasPublicId;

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
            'position' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<ExamAttempt, $this>
     */
    public function attempt(): BelongsTo
    {
        return $this->belongsTo(ExamAttempt::class, 'attempt_id');
    }

    /**
     * @return BelongsTo<ExamVersionQuestion, $this>
     */
    public function versionQuestion(): BelongsTo
    {
        return $this->belongsTo(ExamVersionQuestion::class, 'exam_version_question_id');
    }

    /**
     * @return HasOne<AttemptAnswer, $this>
     */
    public function answer(): HasOne
    {
        return $this->hasOne(AttemptAnswer::class, 'attempt_question_id');
    }
}
