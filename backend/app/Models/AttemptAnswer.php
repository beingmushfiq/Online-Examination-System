<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $attempt_question_id
 * @property string|null $selected_option
 * @property int $revision
 * @property Carbon|null $answered_at
 * @property bool|null $is_correct
 * @property string|null $marks_awarded
 * @property Carbon $created_at
 * @property Carbon $updated_at
 */
class AttemptAnswer extends Model
{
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
            'revision' => 'integer',
            'answered_at' => 'datetime',
            'is_correct' => 'boolean',
            'marks_awarded' => 'decimal:2',
        ];
    }

    /**
     * @return BelongsTo<AttemptQuestion, $this>
     */
    public function attemptQuestion(): BelongsTo
    {
        return $this->belongsTo(AttemptQuestion::class, 'attempt_question_id');
    }
}
