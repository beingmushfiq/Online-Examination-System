<?php

namespace App\Models;

use App\Enums\Difficulty;
use App\Enums\QuestionStatus;
use App\Models\Concerns\HasPublicId;
use Database\Factories\QuestionFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $public_id
 * @property int $category_id
 * @property string $question_text
 * @property string $option_a
 * @property string $option_b
 * @property string $option_c
 * @property string $option_d
 * @property string $correct_answer
 * @property string|null $explanation
 * @property Difficulty $difficulty
 * @property QuestionStatus $status
 * @property string $content_hash
 * @property int $created_by
 * @property int|null $updated_by
 * @property Carbon $created_at
 * @property Carbon $updated_at
 */
class Question extends Model
{
    /** @use HasFactory<QuestionFactory> */
    use HasFactory, HasPublicId;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'category_id',
        'question_text',
        'option_a',
        'option_b',
        'option_c',
        'option_d',
        'correct_answer',
        'explanation',
        'difficulty',
        'status',
        'content_hash',
        'created_by',
        'updated_by',
    ];

    /**
     * Correct answer must never be serialized unintentionally.
     *
     * @var list<string>
     */
    protected $hidden = [
        'id',
        'correct_answer',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'difficulty' => Difficulty::class,
            'status' => QuestionStatus::class,
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (self $question): void {
            $question->content_hash = self::computeContentHash(
                $question->question_text,
                $question->option_a,
                $question->option_b,
                $question->option_c,
                $question->option_d,
            );
        });
    }

    public static function computeContentHash(
        string $text,
        string $a,
        string $b,
        string $c,
        string $d,
    ): string {
        $normalize = static fn (string $v): string => mb_strtolower(preg_replace('/\s+/', ' ', trim($v)) ?? '');

        return hash('sha256', implode('|', [
            $normalize($text),
            $normalize($a),
            $normalize($b),
            $normalize($c),
            $normalize($d),
        ]));
    }

    /**
     * @return BelongsTo<Category, $this>
     */
    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    /**
     * @return HasMany<ExamVersionQuestion, $this>
     */
    public function versionUsages(): HasMany
    {
        return $this->hasMany(ExamVersionQuestion::class, 'question_id');
    }
}
