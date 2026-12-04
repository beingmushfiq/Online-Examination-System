<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('exam_attempts', function (Blueprint $table) {
            $table->id();
            $table->char('public_id', 26)->unique();
            $table->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('exam_id')->constrained('exams')->restrictOnDelete();
            $table->foreignId('exam_version_id')->constrained('exam_versions')->restrictOnDelete();
            $table->unsignedSmallInteger('attempt_number');
            $table->enum('status', ['in_progress', 'submitted', 'auto_submitted', 'voided'])
                ->default('in_progress');
            // Nullable unique key ("{user_id}:{exam_id}" while in_progress, NULL once terminal) enforces 1 active attempt at DB level.
            $table->string('active_key', 64)->nullable()->unique();
            $table->dateTime('started_at', 6);
            $table->dateTime('expires_at', 6);
            $table->dateTime('submitted_at', 6)->nullable();
            $table->dateTime('finalized_at', 6)->nullable();
            $table->enum('finalization_reason', ['manual', 'client_timer', 'deadline_job', 'reconciliation'])
                ->nullable();
            $table->string('void_reason', 500)->nullable();
            $table->foreignId('voided_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->dateTime('voided_at', 6)->nullable();
            $table->char('lease_token_hash', 64)->nullable();
            $table->dateTime('lease_expires_at', 6)->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'exam_id', 'attempt_number']);
            $table->index(['status', 'expires_at']);
            $table->index(['exam_id', 'status']);
        });

        Schema::create('attempt_questions', function (Blueprint $table) {
            $table->id();
            $table->char('public_id', 26)->unique();
            $table->foreignId('attempt_id')->constrained('exam_attempts')->restrictOnDelete();
            $table->foreignId('exam_version_question_id')->constrained('exam_version_questions')->restrictOnDelete();
            $table->unsignedInteger('position');
            $table->char('option_order', 4)->default('ABCD');
            $table->timestamps();

            $table->unique(['attempt_id', 'position']);
            $table->unique(['attempt_id', 'exam_version_question_id']);
        });

        Schema::create('attempt_answers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('attempt_question_id')->unique()->constrained('attempt_questions')->restrictOnDelete();
            $table->enum('selected_option', ['A', 'B', 'C', 'D'])->nullable();
            $table->unsignedInteger('revision')->default(0);
            $table->dateTime('answered_at', 6)->nullable();
            $table->boolean('is_correct')->nullable();
            $table->decimal('marks_awarded', 8, 2)->nullable();
            $table->timestamps();
        });

        Schema::create('results', function (Blueprint $table) {
            $table->id();
            $table->char('public_id', 26)->unique();
            $table->foreignId('attempt_id')->unique()->constrained('exam_attempts')->restrictOnDelete();
            $table->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('exam_id')->constrained('exams')->restrictOnDelete();
            $table->foreignId('exam_version_id')->constrained('exam_versions')->restrictOnDelete();
            $table->decimal('score', 8, 2);
            $table->decimal('total_marks', 8, 2);
            $table->decimal('percentage', 5, 2);
            $table->boolean('passed');
            $table->unsignedInteger('correct_count');
            $table->unsignedInteger('incorrect_count');
            $table->unsignedInteger('unanswered_count');
            $table->dateTime('submitted_at', 6);
            $table->enum('visibility', ['pending_release', 'released', 'withheld'])->default('released');
            $table->timestamp('released_at')->nullable();
            $table->foreignId('released_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->string('visibility_reason', 500)->nullable();
            $table->timestamps();

            $table->index(['user_id', 'submitted_at']);
            $table->index(['exam_id', 'visibility']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('results');
        Schema::dropIfExists('attempt_answers');
        Schema::dropIfExists('attempt_questions');
        Schema::dropIfExists('exam_attempts');
    }
};
