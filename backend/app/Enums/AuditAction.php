<?php

namespace App\Enums;

enum AuditAction: string
{
    case AuthRegistered = 'auth.registered';
    case AuthLoginSucceeded = 'auth.login.succeeded';
    case AuthLoginFailed = 'auth.login.failed';
    case AuthLoginLocked = 'auth.login.locked';
    case AuthLoginBlockedStatus = 'auth.login.blocked_status';
    case AuthLogout = 'auth.logout';
    case AuthPasswordResetRequested = 'auth.password_reset.requested';
    case AuthPasswordResetCompleted = 'auth.password_reset.completed';
    case AuthPasswordChanged = 'auth.password.changed';
    case AuthMfaEnrolled = 'auth.mfa.enrolled';
    case AuthMfaConfirmed = 'auth.mfa.confirmed';
    case AuthMfaChallengeSucceeded = 'auth.mfa.challenge.succeeded';
    case AuthMfaChallengeFailed = 'auth.mfa.challenge.failed';
    case AuthMfaDisabled = 'auth.mfa.disabled';
    case AuthMfaRecoveryRegenerated = 'auth.mfa.recovery.regenerated';
    case AuthSudoConfirmed = 'auth.sudo.confirmed';
    case AuthSudoFailed = 'auth.sudo.failed';
    case AuthSessionRevoked = 'auth.session.revoked';

    case AccountAdminProvisioned = 'account.admin.provisioned';
    case AccountStatusChanged = 'account.status.changed';
    case AccountProfileUpdated = 'account.profile.updated';
    case AccountAvatarUpdated = 'account.avatar.updated';
    case AccountAvatarRemoved = 'account.avatar.removed';
    case AdminStudentProfileUpdated = 'admin.student.profile_updated';
    case AdminStudentSessionsRevoked = 'admin.student.sessions_revoked';
    case AuthorizationDenied = 'authorization.denied';

    case CategoryCreated = 'category.created';
    case CategoryUpdated = 'category.updated';
    case CategoryDeleted = 'category.deleted';

    case QuestionCreated = 'question.created';
    case QuestionUpdated = 'question.updated';
    case QuestionArchived = 'question.archived';
    case QuestionRestored = 'question.restored';
    case QuestionDeleted = 'question.deleted';
    case QuestionCsvImported = 'question.csv_imported';
    case QuestionCsvExported = 'question.csv_exported';

    case ExamCreated = 'exam.created';
    case ExamDraftUpdated = 'exam.draft.updated';
    case ExamOperationalUpdated = 'exam.operational.updated';
    case ExamPublished = 'exam.published';
    case ExamClosed = 'exam.closed';
    case ExamReopened = 'exam.reopened';
    case ExamArchived = 'exam.archived';

    case AttemptStarted = 'attempt.started';
    case AttemptSubmitted = 'attempt.submitted';
    case AttemptAutoSubmitted = 'attempt.auto_submitted';
    case AttemptVoided = 'attempt.voided';

    case ResultCreated = 'result.created';
    case ResultReleased = 'result.released';
    case ResultWithheld = 'result.withheld';
    case ResultsExported = 'result.exported';

    case OpsReconciledOverdue = 'ops.reconcile_overdue';
    case OpsReleasedDueResults = 'ops.release_due_results';
}
