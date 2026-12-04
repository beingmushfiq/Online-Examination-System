<?php

use App\Enums\AccountStatus;

test('account status transitions enforce explicit state machine rules', function (AccountStatus $from, AccountStatus $to, bool $allowed): void {
    expect($from->canTransitionTo($to))->toBe($allowed);
})->with([
    'pending -> active' => [AccountStatus::PendingVerification, AccountStatus::Active, true],
    'pending -> deactivated' => [AccountStatus::PendingVerification, AccountStatus::Deactivated, true],
    'pending -> suspended denied' => [AccountStatus::PendingVerification, AccountStatus::Suspended, false],
    'active -> suspended' => [AccountStatus::Active, AccountStatus::Suspended, true],
    'active -> deactivated' => [AccountStatus::Active, AccountStatus::Deactivated, true],
    'active -> pending denied' => [AccountStatus::Active, AccountStatus::PendingVerification, false],
    'suspended -> active' => [AccountStatus::Suspended, AccountStatus::Active, true],
    'suspended -> deactivated' => [AccountStatus::Suspended, AccountStatus::Deactivated, true],
    'deactivated -> active denied (terminal)' => [AccountStatus::Deactivated, AccountStatus::Active, false],
    'deactivated -> suspended denied (terminal)' => [AccountStatus::Deactivated, AccountStatus::Suspended, false],
]);

test('only active accounts can authenticate', function (): void {
    expect(AccountStatus::Active->canAuthenticate())->toBeTrue()
        ->and(AccountStatus::PendingVerification->canAuthenticate())->toBeFalse()
        ->and(AccountStatus::Suspended->canAuthenticate())->toBeFalse()
        ->and(AccountStatus::Deactivated->canAuthenticate())->toBeFalse();
});
