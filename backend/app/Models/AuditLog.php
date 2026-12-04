<?php

namespace App\Models;

use App\Enums\AuditOutcome;
use App\Models\Concerns\HasPublicId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use LogicException;

/**
 * Append-only audit log model. Updates and deletions are forbidden.
 *
 * @property int $id
 * @property string $public_id
 * @property int|null $actor_id
 * @property string|null $actor_role
 * @property string $action
 * @property string|null $target_type
 * @property string|null $target_public_id
 * @property AuditOutcome $outcome
 * @property string|null $reason
 * @property string|null $request_id
 * @property string|null $ip_prefix
 * @property string|null $user_agent_hash
 * @property array<string, mixed>|null $metadata
 * @property Carbon $created_at
 */
class AuditLog extends Model
{
    use HasPublicId;

    public const UPDATED_AT = null;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'actor_id',
        'actor_role',
        'action',
        'target_type',
        'target_public_id',
        'outcome',
        'reason',
        'request_id',
        'ip_prefix',
        'user_agent_hash',
        'metadata',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'outcome' => AuditOutcome::class,
            'metadata' => 'array',
            'created_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::updating(function (): never {
            throw new LogicException('Audit logs are immutable and cannot be updated.');
        });

        static::deleting(function (): never {
            throw new LogicException('Audit logs are append-only and cannot be deleted.');
        });
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }
}
