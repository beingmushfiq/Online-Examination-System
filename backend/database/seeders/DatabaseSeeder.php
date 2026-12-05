<?php

namespace Database\Seeders;

use App\Domain\Exams\ExamDraftService;
use App\Domain\Exams\ExamPublicationService;
use App\Domain\Questions\CategoryService;
use App\Domain\Questions\QuestionService;
use App\Enums\AccountStatus;
use App\Enums\Difficulty;
use App\Enums\QuestionStatus;
use App\Enums\ResultReleasePolicy;
use App\Enums\UserRole;
use App\Models\Exam;
use App\Models\Question;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed development / E2E fixture accounts and realistic CSE examination data.
     */
    public function run(): void
    {
        if (! app()->environment(['local', 'e2e', 'testing'])) {
            $this->command?->warn('DatabaseSeeder skipped: non-development environment.');

            return;
        }

        // Fixed deterministic Base32 secret used ONLY for local/E2E testing of TOTP MFA.
        $e2eTotpSecret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

        $admin = User::query()->firstOrNew(['email' => 'admin@oes.local']);
        $admin->forceFill([
            'name' => 'Dr. System Administrator',
            'department' => 'Computer Science & Engineering',
            'password' => 'AdminPass123!',
            'role' => UserRole::Admin,
            'status' => AccountStatus::Active,
            'mfa_secret' => app()->environment('e2e') ? $e2eTotpSecret : null,
            'mfa_confirmed_at' => app()->environment('e2e') ? now('UTC') : null,
            'mfa_recovery_codes' => app()->environment('e2e') ? [Hash::make('E2E01-REC01')] : null,
        ])->save();

        $student = User::query()->firstOrNew(['email' => 'student@oes.local']);
        $student->forceFill([
            'name' => 'Amina Rahman',
            'department' => 'Computer Science & Engineering',
            'batch' => 'CSE-22',
            'password' => 'StudentPass123!',
            'role' => UserRole::Student,
            'status' => AccountStatus::Active,
        ])->save();

        // Development & Academic Demo Accounts (local/dev fixture credentials only)
        $demoStudents = [
            [
                'email' => 'toufiq@gmail.com',
                'name' => 'Khandaker Mostafizur Rahman',
                'student_id' => '2233081416',
                'department' => 'Computer Science & Engineering',
                'batch' => 'CSE-22',
                'phone' => '+880 1711-000101',
            ],
            [
                'email' => 'noorjahan@gmail.com',
                'name' => 'Noorjahan Khatun',
                'student_id' => '2233081401',
                'department' => 'Computer Science & Engineering',
                'batch' => 'CSE-22',
                'phone' => '+880 1711-000102',
            ],
            [
                'email' => 'sumaiya@gmail.com',
                'name' => 'Sumaiya',
                'student_id' => '2241081241',
                'department' => 'Computer Science & Engineering',
                'batch' => 'CSE-24',
                'phone' => '+880 1711-000103',
            ],
        ];

        foreach ($demoStudents as $entry) {
            $demoStudent = User::query()->firstOrNew(['email' => $entry['email']]);
            $demoStudent->forceFill([
                'name' => $entry['name'],
                'student_id' => $entry['student_id'],
                'department' => $entry['department'],
                'batch' => $entry['batch'],
                'phone' => $entry['phone'],
                'password' => '12345678', // gitleaks:allow
                'role' => UserRole::Student,
                'status' => AccountStatus::Active,
            ])->save();
        }

        $superAdmin = User::query()->firstOrNew(['email' => 'admin@gmail.com']);
        $superAdmin->forceFill([
            'name' => 'Super Admin',
            'department' => 'Academic Examination Board',
            'password' => '12345678', // gitleaks:allow
            'role' => UserRole::Admin,
            'status' => AccountStatus::Active,
        ])->save();

        $suspended = User::query()->firstOrNew(['email' => 'suspended@oes.local']);
        $suspended->forceFill([
            'name' => 'Suspended Student',
            'password' => 'StudentPass123!',
            'role' => UserRole::Student,
            'status' => AccountStatus::Suspended,
            'status_reason' => 'Seeded suspension fixture',
            'status_changed_at' => now('UTC'),
        ])->save();

        if (! Exam::query()->exists()) {
            $categoryService = app(CategoryService::class);
            $questionService = app(QuestionService::class);
            $draftService = app(ExamDraftService::class);
            $pubService = app(ExamPublicationService::class);

            $dsCat = $categoryService->create(['name' => 'Data Structures & Algorithms', 'description' => 'Core algorithmic complexity and structures'], $admin);
            $dbCat = $categoryService->create(['name' => 'Database Management Systems', 'description' => 'Relational modeling, normalization, and transactions'], $admin);
            $secCat = $categoryService->create(['name' => 'Web Security', 'description' => 'Authentication, access control, and OWASP controls'], $admin);

            $questionsData = [
                [$dsCat->id, 'What is the average-case time complexity of lookup in a well-distributed hash table?', 'O(1)', 'O(log n)', 'O(n)', 'O(n log n)', 'A', Difficulty::Easy, 'Hash tables compute bucket indices directly in constant average time.'],
                [$dsCat->id, 'Which traversal of a Binary Search Tree yields keys in ascending sorted order?', 'Preorder', 'Inorder', 'Postorder', 'Level-order', 'B', Difficulty::Easy, 'Inorder visits Left, Node, Right, yielding sorted order on a BST.'],
                [$dbCat->id, 'Which SQL anomaly does a row-level SELECT ... FOR UPDATE lock prevent during concurrent writes?', 'Syntax error', 'Lost update / race condition', 'Missing foreign key', 'Schema drift', 'B', Difficulty::Medium, 'FOR UPDATE serializes concurrent transactions reading and updating the same row.'],
                [$dbCat->id, 'In relational database normalization, Third Normal Form (3NF) eliminates which kind of dependency?', 'Primary key dependency', 'Transitive dependency on non-key attributes', 'Atomic domain values', 'Foreign key indexes', 'B', Difficulty::Medium, '3NF ensures non-prime attributes depend only on candidate keys, not other non-prime attributes.'],
                [$secCat->id, 'Where should first-party SPA session identifiers be stored to mitigate XSS token theft?', 'localStorage', 'sessionStorage', 'HttpOnly, SameSite cookies', 'URL query string', 'C', Difficulty::Easy, 'HttpOnly cookies cannot be read by JavaScript via document.cookie.'],
                [$secCat->id, 'Which HTTP status code indicates an optimistic concurrency revision conflict?', '200 OK', '401 Unauthorized', '409 Conflict', '500 Internal Server Error', 'C', Difficulty::Medium, '409 Conflict signals the target resource state conflicts with the submitted revision.'],
            ];

            /** @var list<Question> $createdQuestions */
            $createdQuestions = [];
            foreach ($questionsData as [$catId, $text, $a, $b, $c, $d, $ans, $diff, $exp]) {
                $createdQuestions[] = $questionService->create([
                    'category_id' => $catId,
                    'question_text' => $text,
                    'option_a' => $a,
                    'option_b' => $b,
                    'option_c' => $c,
                    'option_d' => $d,
                    'correct_answer' => $ans,
                    'explanation' => $exp,
                    'difficulty' => $diff,
                    'status' => QuestionStatus::Active,
                ], $admin);
            }

            $exam = $draftService->createExam([
                'title' => 'CSE-301 Software Engineering & Systems Midterm',
                'description' => 'Covers core algorithms, relational database integrity, and web application security.',
                'instructions' => 'Select one answer per question. The server clock is authoritative and auto-submits when time expires.',
                'duration_minutes' => 30,
                'pass_marks' => 3.00,
                'available_from' => now('UTC')->subHour(),
                'available_until' => now('UTC')->addDays(14),
                'hard_cutoff' => true,
                'max_attempts' => 2,
                'shuffle_questions' => true,
                'shuffle_options' => true,
                'negative_marking_enabled' => false,
                'score_floor_zero' => true,
                'result_release_policy' => ResultReleasePolicy::Immediate,
                'show_score_after_submission' => true,
                'show_correct_answers' => false,
                'questions' => array_map(fn (Question $q): array => [
                    'question_public_id' => $q->public_id,
                    'marks' => 1.00,
                    'negative_marks' => 0.00,
                ], $createdQuestions),
            ], $admin);

            $pubService->publish($exam, $admin);
        }

        $this->command?->info('Seeded local/E2E demo users and sample CSE examination.');
    }
}
