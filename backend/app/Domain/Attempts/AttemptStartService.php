<?php

namespace App\Domain\Attempts;

use App\Domain\Audit\AuditLogger;
use App\Domain\Exams\ExamAvailability;
use App\Enums\AttemptStatus;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Enums\FinalizationReason;
use App\Exceptions\DomainException;
use App\Jobs\FinalizeAttemptAtDeadline;
use App\Models\AttemptQuestion;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\ExamVersion;
use App\Models\ExamVersionQuestion;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class AttemptStartService
{
    public const LEASE_TTL_SECONDS = 40;

    public function __construct(
        private readonly ExamAvailability $examAvailability,
        private readonly DeadlinePolicy $deadlinePolicy,
        private readonly AttemptFinalizationService $finalizationService,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Start a new attempt or resume an existing active attempt transactionally.
     *
     * @return array{attempt: ExamAttempt, lease_token: string|null, lease_conflict: bool, resumed: bool}
     */
    public function startOrResume(User $student, Exam $exam): array
    {
        return DB::transaction(function () use ($student, $exam): array {
            /** @var User $lockedUser */
            $lockedUser = User::query()->whereKey($student->id)->lockForUpdate()->firstOrFail();

            if (! $lockedUser->status->canAuthenticate()) {
                throw new DomainException('Your account is not active.', 'ACCOUNT_SUSPENDED', 403);
            }

            /** @var Exam $lockedExam */
            $lockedExam = Exam::query()->with('currentVersion')->whereKey($exam->id)->firstOrFail();

            $now = CarbonImmutable::now('UTC');

            // Check for an existing active attempt first.
            /** @var ExamAttempt|null $existing */
            $existing = ExamAttempt::query()
                ->where('user_id', $lockedUser->id)
                ->where('exam_id', $lockedExam->id)
                ->where('status', AttemptStatus::InProgress->value)
                ->lockForUpdate()
                ->first();

            if ($existing !== null) {
                if ($now->greaterThanOrEqualTo($existing->expires_at->toImmutable())) {
                    // Existing attempt already expired: finalize it cleanly before checking retry eligibility.
                    $this->finalizationService->finalize($existing->id, FinalizationReason::Reconciliation);
                } else {
                    $leaseActiveElsewhere = $existing->lease_expires_at !== null
                        && $existing->lease_expires_at->toImmutable()->greaterThan($now);

                    if ($leaseActiveElsewhere) {
                        return [
                            'attempt' => $existing->load(['version', 'attemptQuestions.versionQuestion', 'attemptQuestions.answer']),
                            'lease_token' => null,
                            'lease_conflict' => true,
                            'resumed' => true,
                        ];
                    }

                    $plainLease = Str::random(48);
                    $existing->forceFill([
                        'lease_token_hash' => hash('sha256', $plainLease),
                        'lease_expires_at' => $now->addSeconds(self::LEASE_TTL_SECONDS),
                    ])->save();

                    return [
                        'attempt' => $existing->load(['version', 'attemptQuestions.versionQuestion', 'attemptQuestions.answer']),
                        'lease_token' => $plainLease,
                        'lease_conflict' => false,
                        'resumed' => true,
                    ];
                }
            }

            if (! $this->examAvailability->canStart($lockedExam, $now)) {
                throw new DomainException(
                    'This examination is not currently available to start.',
                    'EXAM_UNAVAILABLE',
                    409,
                );
            }

            /** @var ExamVersion|null $version */
            $version = $lockedExam->currentVersion;
            if ($version === null) {
                throw new DomainException('This examination has no published version.', 'EXAM_UNAVAILABLE', 409);
            }

            $nonVoidedCount = ExamAttempt::query()
                ->where('user_id', $lockedUser->id)
                ->where('exam_id', $lockedExam->id)
                ->where('status', '!=', AttemptStatus::Voided->value)
                ->count();

            if ($nonVoidedCount >= $lockedExam->max_attempts) {
                throw new DomainException(
                    'Maximum attempt allowance reached for this examination.',
                    'MAX_ATTEMPTS_REACHED',
                    409,
                );
            }

            $expiresAt = $this->deadlinePolicy->computeExpiresAt(
                $now,
                $version->duration_minutes,
                $lockedExam->available_until?->toImmutable(),
                $lockedExam->hard_cutoff,
            );

            if ($expiresAt->lessThanOrEqualTo($now)) {
                throw new DomainException('Examination window has ended.', 'EXAM_UNAVAILABLE', 409);
            }

            $nextAttemptNumber = ((int) ExamAttempt::query()
                ->where('user_id', $lockedUser->id)
                ->where('exam_id', $lockedExam->id)
                ->max('attempt_number')) + 1;

            $plainLease = Str::random(48);

            $attempt = new ExamAttempt;
            $attempt->forceFill([
                'user_id' => $lockedUser->id,
                'exam_id' => $lockedExam->id,
                'exam_version_id' => $version->id,
                'attempt_number' => $nextAttemptNumber,
                'status' => AttemptStatus::InProgress,
                'active_key' => "{$lockedUser->id}:{$lockedExam->id}",
                'started_at' => $now,
                'expires_at' => $expiresAt,
                'lease_token_hash' => hash('sha256', $plainLease),
                'lease_expires_at' => $now->addSeconds(self::LEASE_TTL_SECONDS),
            ])->save();

            /** @var list<ExamVersionQuestion> $versionQuestions */
            $versionQuestions = ExamVersionQuestion::query()
                ->where('exam_version_id', $version->id)
                ->orderBy('sort_order')
                ->get()
                ->all();

            if ($version->shuffle_questions && count($versionQuestions) > 1) {
                $versionQuestions = $this->cryptoShuffle($versionQuestions);
            }

            $position = 1;
            foreach ($versionQuestions as $vq) {
                $options = ['A', 'B', 'C', 'D'];
                if ($version->shuffle_options) {
                    $options = $this->cryptoShuffle($options);
                }

                $aq = new AttemptQuestion;
                $aq->forceFill([
                    'attempt_id' => $attempt->id,
                    'exam_version_question_id' => $vq->id,
                    'position' => $position++,
                    'option_order' => implode('', $options),
                ])->save();
            }

            $this->auditLogger->record(
                AuditAction::AttemptStarted,
                AuditOutcome::Success,
                actor: $lockedUser,
                targetType: 'exam_attempt',
                targetPublicId: $attempt->public_id,
                metadata: [
                    'exam_public_id' => $lockedExam->public_id,
                    'version_number' => $version->version_number,
                    'attempt_number' => $nextAttemptNumber,
                ],
            );

            FinalizeAttemptAtDeadline::dispatch($attempt->id)
                ->delay($expiresAt->addSeconds(3))
                ->afterCommit();

            return [
                'attempt' => $attempt->load(['version', 'attemptQuestions.versionQuestion', 'attemptQuestions.answer']),
                'lease_token' => $plainLease,
                'lease_conflict' => false,
                'resumed' => false,
            ];
        });
    }

    /**
     * Cryptographically unbiased Fisher-Yates shuffle using random_int().
     *
     * @template T
     *
     * @param  list<T>  $items
     * @return list<T>
     */
    private function cryptoShuffle(array $items): array
    {
        $count = count($items);
        for ($i = $count - 1; $i > 0; $i--) {
            $j = random_int(0, $i);
            [$items[$i], $items[$j]] = [$items[$j], $items[$i]];
        }

        return $items;
    }
}
