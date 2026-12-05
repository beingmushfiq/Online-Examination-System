<?php

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

function createPngUpload(string $name = 'avatar.png', int $width = 120, int $height = 90): UploadedFile
{
    $image = imagecreatetruecolor($width, $height);
    $color = imagecolorallocate($image, 36, 99, 235);
    imagefilledrectangle($image, 0, 0, $width, $height, $color);
    ob_start();
    imagepng($image);
    $bytes = ob_get_clean();
    unset($image);

    $tmp = tempnam(sys_get_temp_dir(), 'oes_avatar_');
    file_put_contents($tmp, $bytes);

    return new UploadedFile($tmp, $name, 'image/png', null, true);
}

test('student updates extended profile, uploads and removes avatar, and isolates avatar access', function (): void {
    Storage::fake('local');

    $student = User::factory()->create(['name' => 'Test Candidate']);
    $otherStudent = User::factory()->create(['name' => 'Other Candidate']);
    $admin = User::factory()->admin()->create([
        'password' => 'AdminPass123!',
    ]);

    $this->actingAs($student, 'web');

    $profileRes = $this->withHeaders(spaHeaders())->putJson('/api/v1/me/profile', [
        'name' => 'Updated Candidate',
        'phone' => '+880 1711-112233',
        'department' => 'Computer Science & Engineering',
        'batch' => 'CSE-22',
    ])->assertOk();

    $profileRes->assertJsonPath('data.user.name', 'Updated Candidate')
        ->assertJsonPath('data.user.phone', '+880 1711-112233')
        ->assertJsonPath('data.user.department', 'Computer Science & Engineering')
        ->assertJsonPath('data.user.batch', 'CSE-22');

    // Reject SVG uploads explicitly
    $svgFile = UploadedFile::fake()->create('evil.svg', 10, 'image/svg+xml');
    $this->withHeaders(spaHeaders())->post('/api/v1/me/avatar', ['avatar' => $svgFile])
        ->assertStatus(422);

    // Valid PNG upload re-encoded cleanly
    $uploadRes = $this->withHeaders(spaHeaders())->post('/api/v1/me/avatar', [
        'avatar' => createPngUpload(),
    ])->assertOk();

    $avatarUrl = $uploadRes->json('data.user.avatar_url');
    expect($avatarUrl)->toStartWith('/api/v1/users/'.$student->public_id.'/avatar?v=');

    $student->refresh();
    expect($student->avatar_path)->not->toBeNull();
    Storage::disk('local')->assertExists($student->avatar_path);

    // Self can fetch avatar
    $this->withHeaders(spaHeaders())->get($avatarUrl)
        ->assertOk()
        ->assertHeader('X-Content-Type-Options', 'nosniff');

    // Another student is denied (403)
    Sanctum::actingAs($otherStudent);
    $this->withHeaders(spaHeaders())->getJson($avatarUrl)->assertStatus(403);

    // Admin can view any student avatar
    Sanctum::actingAs($admin);
    $this->withHeaders(spaHeaders())->get($avatarUrl)->assertOk();

    // Owner deletes avatar
    Sanctum::actingAs($student);
    $deleteRes = $this->withHeaders(spaHeaders())->deleteJson('/api/v1/me/avatar')->assertOk();
    expect($deleteRes->json('data.user.avatar_url'))->toBeNull();
    $this->withHeaders(spaHeaders())->get($avatarUrl)->assertStatus(404);
});

test('admin inspects detailed student profile, edits academic metadata, uploads photo, and revokes sessions', function (): void {
    Storage::fake('local');

    $admin = User::factory()->admin()->create([
        'password' => 'AdminPass123!',
    ]);
    $student = User::factory()->create([
        'name' => 'Student Alpha',
        'student_id' => '2233081999',
        'department' => 'CSE',
        'batch' => 'CSE-22',
    ]);

    DB::table((string) config('session.table', 'sessions'))->insert([
        'id' => 'stu-active-sess-1',
        'user_id' => $student->id,
        'ip_address' => '127.0.0.1',
        'user_agent' => 'Playwright/1.0',
        'payload' => 'serialized',
        'last_activity' => now()->timestamp,
    ]);

    $this->actingAs($admin, 'web');
    $this->withHeaders(spaHeaders())->postJson('/api/v1/me/confirm-access', [
        'password' => 'AdminPass123!',
    ])->assertOk();

    $detailRes = $this->withHeaders(spaHeaders())->getJson('/api/v1/admin/students/'.$student->public_id)
        ->assertOk()
        ->assertJsonPath('data.student.student_id', '2233081999')
        ->assertJsonPath('data.student.active_sessions_count', 1)
        ->assertJsonStructure([
            'data' => [
                'student' => ['id', 'student_id', 'name', 'email', 'phone', 'department', 'batch', 'avatar_url', 'active_sessions_count'],
                'stats' => ['total_attempts', 'total_results', 'pass_rate', 'average_percentage', 'highest_percentage'],
                'attempts',
                'recent_results',
                'audit_logs',
            ],
        ]);

    expect($detailRes->json('data.stats.total_attempts'))->toBe(0);

    $this->withHeaders(spaHeaders())->putJson('/api/v1/admin/students/'.$student->public_id, [
        'name' => 'Student Alpha Updated',
        'student_id' => '2233081998',
        'phone' => '+880 1811-000111',
        'department' => 'Software Engineering',
        'batch' => 'SE-22',
    ])->assertOk()
        ->assertJsonPath('data.student.name', 'Student Alpha Updated')
        ->assertJsonPath('data.student.student_id', '2233081998')
        ->assertJsonPath('data.student.department', 'Software Engineering');

    $this->withHeaders(spaHeaders())->post('/api/v1/admin/students/'.$student->public_id.'/avatar', [
        'avatar' => createPngUpload('student.png'),
    ])->assertOk();
    expect($student->fresh()->avatar_path)->not->toBeNull();

    $this->withHeaders(spaHeaders())->deleteJson('/api/v1/admin/students/'.$student->public_id.'/sessions')
        ->assertOk()
        ->assertJsonPath('data.revoked_count', 1);

    expect(DB::table((string) config('session.table', 'sessions'))->where('user_id', $student->id)->count())->toBe(0);
});
