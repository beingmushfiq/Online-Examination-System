<?php

namespace App\Notifications;

use App\Models\Result;
use Illuminate\Notifications\Notification;

final class ResultReleasedNotification extends Notification
{
    public function __construct(
        private readonly Result $result,
    ) {}

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        return ['database'];
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        $title = $this->result->version !== null ? $this->result->version->title : 'Examination';

        return [
            'kind' => 'result_released',
            'title' => "Result released: {$title}",
            'message' => 'Your evaluated score and examination breakdown are now available.',
            'result_id' => $this->result->public_id,
            'exam_id' => $this->result->exam?->public_id,
            'exam_title' => $title,
        ];
    }
}
