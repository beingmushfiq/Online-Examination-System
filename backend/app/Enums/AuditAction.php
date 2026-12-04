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
    case AuthorizationDenied = 'authorization.denied';
}
