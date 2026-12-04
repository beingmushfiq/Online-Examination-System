<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->char('public_id', 26)->unique()->after('id');
            $table->enum('role', ['student', 'admin'])->default('student')->after('password');
            $table->enum('status', ['pending_verification', 'active', 'suspended', 'deactivated'])
                ->default('active')
                ->after('role');
            $table->text('mfa_secret')->nullable()->after('status');
            $table->timestamp('mfa_confirmed_at')->nullable()->after('mfa_secret');
            $table->text('mfa_recovery_codes')->nullable()->after('mfa_confirmed_at');
            $table->string('status_reason', 500)->nullable()->after('mfa_recovery_codes');
            $table->timestamp('status_changed_at')->nullable()->after('status_reason');
            $table->foreignId('status_changed_by')
                ->nullable()
                ->after('status_changed_at')
                ->constrained('users')
                ->nullOnDelete();
            $table->timestamp('last_login_at')->nullable()->after('status_changed_by');

            $table->index(['role', 'status']);
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropForeign(['status_changed_by']);
            $table->dropIndex(['role', 'status']);
            $table->dropColumn([
                'public_id',
                'role',
                'status',
                'mfa_secret',
                'mfa_confirmed_at',
                'mfa_recovery_codes',
                'status_reason',
                'status_changed_at',
                'status_changed_by',
                'last_login_at',
            ]);
        });
    }
};
