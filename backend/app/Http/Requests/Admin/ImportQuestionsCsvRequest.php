<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\Validator;

final class ImportQuestionsCsvRequest extends FormRequest
{
    public const MAX_BYTES = 2_097_152; // 2 MiB

    public function authorize(): bool
    {
        return $this->user()?->isAdmin() ?? false;
    }

    protected function prepareForValidation(): void
    {
        $dryRun = $this->input('dry_run');
        if ($dryRun === 'true') {
            $this->merge(['dry_run' => true]);
        } elseif ($dryRun === 'false') {
            $this->merge(['dry_run' => false]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'dry_run' => ['sometimes', 'boolean'],
            'file' => [
                'nullable',
                'required_without:csv',
                'prohibits:csv',
                'file',
                'mimes:csv,txt',
                'mimetypes:text/csv,text/plain,application/csv,application/vnd.ms-excel,text/x-csv,application/x-csv',
                'max:2048',
            ],
            'csv' => [
                'nullable',
                'required_without:file',
                'prohibits:file',
                'string',
                'min:1',
                'max:'.self::MAX_BYTES,
            ],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $file = $this->file('file');
            if ($file instanceof UploadedFile) {
                $content = $file->getContent();
                if ($content === '' || strlen($content) > self::MAX_BYTES) {
                    $validator->errors()->add('file', 'Uploaded CSV file exceeds the maximum allowed size.');

                    return;
                }
                if (str_contains($content, "\0")) {
                    $validator->errors()->add('file', 'Uploaded file contains invalid binary bytes.');
                }
            }
        });
    }

    public function resolveCsvContent(): string
    {
        $uploaded = $this->file('file');
        if ($uploaded instanceof UploadedFile) {
            return (string) $uploaded->getContent();
        }

        $csv = $this->validated('csv');

        return is_string($csv) ? $csv : '';
    }

    public function isDryRun(): bool
    {
        return (bool) ($this->validated('dry_run') ?? true);
    }
}
