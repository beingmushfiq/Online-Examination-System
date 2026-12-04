<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('exams', function (Blueprint $table) {
            $table->id();
            $table->char('public_id', 26)->unique();
            $table->string('slug', 160)->unique();
            $table->enum('status', ['draft', 'published', 'closed', 'archived'])->default('draft');
            $table->unsignedBigInteger('current_version_id')->nullable();
            $table->dateTime('available_from')->nullable();
            $table->dateTime('available_until')->nullable();
            $table->boolean('hard_cutoff')->default(true);
            $table->unsignedTinyInteger('max_attempts')->default(1);
            $table->timestamp('closed_at')->nullable();
            $table->timestamp('archived_at')->nullable();
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();

            $table->index(['status', 'available_from', 'available_until']);
        });

        Schema::create('exam_versions', function (Blueprint $table) {
            $table->id();
            $table->char('public_id', 26)->unique();
            $table->foreignId('exam_id')->constrained('exams')->restrictOnDelete();
            $table->unsignedInteger('version_number');
            $table->enum('status', ['draft', 'published', 'superseded'])->default('draft');
            $table->string('draft_lock_key', 40)
                ->nullable()
                ->storedAs("IF(status = 'draft', CAST(exam_id AS CHAR(40)), NULL)")
                ->unique();
            $table->string('title', 200);
            $table->text('description')->nullable();
            $table->text('instructions')->nullable();
            $table->unsignedSmallInteger('duration_minutes')->default(30);
            $table->decimal('total_marks', 8, 2)->default(0.00);
            $table->decimal('pass_marks', 8, 2)->default(0.00);
            $table->boolean('shuffle_questions')->default(false);
            $table->boolean('shuffle_options')->default(false);
            $table->boolean('negative_marking_enabled')->default(false);
            $table->boolean('score_floor_zero')->default(true);
            $table->enum('result_release_policy', ['immediate', 'after_exam_closes', 'manual'])
                ->default('immediate');
            $table->boolean('show_score_after_submission')->default(true);
            $table->boolean('show_correct_answers')->default(false);
            $table->timestamp('published_at')->nullable();
            $table->foreignId('published_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->timestamps();

            $table->unique(['exam_id', 'version_number']);
            $table->index(['exam_id', 'status']);
        });

        Schema::table('exams', function (Blueprint $table) {
            $table->foreign('current_version_id')
                ->references('id')
                ->on('exam_versions')
                ->restrictOnDelete();
        });

        Schema::create('exam_version_questions', function (Blueprint $table) {
            $table->id();
            $table->char('public_id', 26)->unique();
            $table->foreignId('exam_version_id')->constrained('exam_versions')->cascadeOnDelete();
            $table->foreignId('question_id')->constrained('questions')->restrictOnDelete();
            $table->unsignedInteger('sort_order');
            $table->decimal('marks', 8, 2)->default(1.00);
            $table->decimal('negative_marks', 8, 2)->default(0.00);

            // Snapshot fields populated upon publication to guarantee historical immutability.
            $table->text('question_text_snapshot')->nullable();
            $table->string('option_a_snapshot', 500)->nullable();
            $table->string('option_b_snapshot', 500)->nullable();
            $table->string('option_c_snapshot', 500)->nullable();
            $table->string('option_d_snapshot', 500)->nullable();
            $table->enum('correct_answer_snapshot', ['A', 'B', 'C', 'D'])->nullable();
            $table->text('explanation_snapshot')->nullable();
            $table->string('category_name_snapshot', 100)->nullable();
            $table->enum('difficulty_snapshot', ['easy', 'medium', 'hard'])->nullable();
            $table->timestamps();

            $table->unique(['exam_version_id', 'question_id']);
            $table->unique(['exam_version_id', 'sort_order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('exam_version_questions');
        Schema::table('exams', function (Blueprint $table) {
            $table->dropForeign(['current_version_id']);
        });
        Schema::dropIfExists('exam_versions');
        Schema::dropIfExists('exams');
    }
};
