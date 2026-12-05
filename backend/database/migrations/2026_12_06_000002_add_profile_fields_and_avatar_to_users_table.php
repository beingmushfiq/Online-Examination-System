<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->string('phone', 32)->nullable()->after('email');
            $table->string('department', 120)->nullable()->after('phone');
            $table->string('batch', 60)->nullable()->after('department');
            $table->string('avatar_path', 255)->nullable()->after('batch');
            $table->timestamp('avatar_updated_at')->nullable()->after('avatar_path');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn([
                'phone',
                'department',
                'batch',
                'avatar_path',
                'avatar_updated_at',
            ]);
        });
    }
};
