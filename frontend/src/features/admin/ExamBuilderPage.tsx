import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  ErrorState,
  FormField,
  Input,
  PageHeader,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '@/components/ui'
import { ApiError } from '@/lib/api/error'
import { queryKeys } from '@/lib/query/keys'
import { adminApi } from './api'
import type { AdminQuestion, ResultReleasePolicy } from './api'

interface SelectedQuestionItem {
  question_public_id: string
  question_text: string
  category_name: string | null
  difficulty: string | null
  marks: number
  negative_marks: number
}

interface BuilderState {
  title: string
  description: string
  instructions: string
  duration_minutes: number
  pass_marks: number
  available_from: string
  available_until: string
  hard_cutoff: boolean
  max_attempts: number
  shuffle_questions: boolean
  shuffle_options: boolean
  negative_marking_enabled: boolean
  score_floor_zero: boolean
  result_release_policy: ResultReleasePolicy
  show_score_after_submission: boolean
  show_correct_answers: boolean
  questions: SelectedQuestionItem[]
}

const STEPS = [
  { id: 1, title: 'Basic Info', description: 'Title and student instructions' },
  { id: 2, title: 'Questions', description: 'Select and order bank items' },
  { id: 3, title: 'Scoring', description: 'Marks, pass score & negative marking' },
  { id: 4, title: 'Schedule & Rules', description: 'Timing, attempts & result visibility' },
  { id: 5, title: 'Review & Publish', description: 'Verify checklist before launch' },
] as const

const DEFAULT_STATE: BuilderState = {
  title: '',
  description: '',
  instructions: '',
  duration_minutes: 60,
  pass_marks: 0,
  available_from: '',
  available_until: '',
  hard_cutoff: false,
  max_attempts: 1,
  shuffle_questions: false,
  shuffle_options: false,
  negative_marking_enabled: false,
  score_floor_zero: true,
  result_release_policy: 'immediate',
  show_score_after_submission: true,
  show_correct_answers: false,
  questions: [],
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function ExamBuilderPage() {
  const { examId } = useParams<{ examId: string }>()
  const isEditing = Boolean(examId)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { notify } = useToast()

  const [step, setStep] = useState(1)
  const [form, setForm] = useState<BuilderState>(DEFAULT_STATE)
  const [hydrated, setHydrated] = useState(!isEditing)
  const [bankSearch, setBankSearch] = useState('')
  const [bankCategory, setBankCategory] = useState('all')

  const examQuery = useQuery({
    queryKey: queryKeys.admin.exam(examId ?? ''),
    queryFn: ({ signal }) => adminApi.getExam(examId!, signal),
    enabled: isEditing,
  })

  const draftQuery = useQuery({
    queryKey: queryKeys.admin.examDraft(examId ?? ''),
    queryFn: ({ signal }) => adminApi.getExamDraft(examId!, signal),
    enabled: isEditing,
  })

  const categoriesQuery = useQuery({
    queryKey: queryKeys.admin.categories,
    queryFn: ({ signal }) => adminApi.listCategories(signal),
  })

  const bankFilters = {
    per_page: 50,
    status: 'active',
    ...(bankSearch.trim() ? { search: bankSearch.trim() } : {}),
    ...(bankCategory !== 'all' ? { category_id: bankCategory } : {}),
  }

  const bankQuery = useQuery({
    queryKey: queryKeys.admin.questions(bankFilters),
    queryFn: ({ signal }) => adminApi.listQuestions(bankFilters, signal),
  })

  useEffect(() => {
    if (!isEditing || hydrated || !examQuery.data || !draftQuery.data) return
    const exam = examQuery.data
    const draft = draftQuery.data
    setForm({
      title: draft.title,
      description: draft.description ?? '',
      instructions: draft.instructions ?? '',
      duration_minutes: draft.duration_minutes,
      pass_marks: Number(draft.pass_marks) || 0,
      available_from: toDatetimeLocalValue(exam.available_from),
      available_until: toDatetimeLocalValue(exam.available_until),
      hard_cutoff: exam.hard_cutoff,
      max_attempts: exam.max_attempts,
      shuffle_questions: draft.shuffle_questions,
      shuffle_options: draft.shuffle_options,
      negative_marking_enabled: draft.negative_marking_enabled,
      score_floor_zero: draft.score_floor_zero,
      result_release_policy: draft.result_release_policy,
      show_score_after_submission: draft.show_score_after_submission,
      show_correct_answers: draft.show_correct_answers,
      questions: (draft.questions ?? [])
        .filter((q) => Boolean(q.question_id))
        .map((q) => ({
          question_public_id: q.question_id!,
          question_text: q.question_text ?? 'Question',
          category_name: q.category_name,
          difficulty: q.difficulty,
          marks: Number(q.marks) || 1,
          negative_marks: Number(q.negative_marks) || 0,
        })),
    })
    setHydrated(true)
  }, [isEditing, hydrated, examQuery.data, draftQuery.data])

  const totalMarks = useMemo(
    () => Number(form.questions.reduce((sum, item) => sum + (Number(item.marks) || 0), 0).toFixed(2)),
    [form.questions],
  )

  const validationChecks = useMemo(
    () => [
      {
        label: 'Examination title has at least 3 characters',
        passed: form.title.trim().length >= 3,
      },
      {
        label: 'At least 1 active question is selected',
        passed: form.questions.length >= 1,
      },
      {
        label: 'Total marks are greater than 0',
        passed: totalMarks > 0,
      },
      {
        label: 'Pass marks do not exceed total marks',
        passed: form.pass_marks >= 0 && form.pass_marks <= totalMarks,
      },
      {
        label: 'Duration is between 1 and 600 minutes',
        passed: form.duration_minutes >= 1 && form.duration_minutes <= 600,
      },
    ],
    [form.title, form.questions.length, totalMarks, form.pass_marks, form.duration_minutes],
  )

  const readyToPublish = validationChecks.every((c) => c.passed)

  const saveMutation = useMutation({
    mutationFn: async ({ publish }: { publish: boolean }) => {
      const versionPayload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        instructions: form.instructions.trim() || null,
        duration_minutes: form.duration_minutes,
        pass_marks: form.pass_marks,
        shuffle_questions: form.shuffle_questions,
        shuffle_options: form.shuffle_options,
        negative_marking_enabled: form.negative_marking_enabled,
        score_floor_zero: form.score_floor_zero,
        result_release_policy: form.result_release_policy,
        show_score_after_submission: form.show_score_after_submission,
        show_correct_answers: form.show_correct_answers,
        questions: form.questions.map((q) => ({
          question_public_id: q.question_public_id,
          marks: q.marks,
          negative_marks: form.negative_marking_enabled ? q.negative_marks : 0,
        })),
      }

      const operationalPayload = {
        available_from: form.available_from ? new Date(form.available_from).toISOString() : null,
        available_until: form.available_until ? new Date(form.available_until).toISOString() : null,
        hard_cutoff: form.hard_cutoff,
        max_attempts: form.max_attempts,
      }

      if (!isEditing) {
        const created = await adminApi.createExam({
          ...versionPayload,
          ...operationalPayload,
        })
        if (publish) {
          return adminApi.publishExam(created.id)
        }
        return created
      }

      await adminApi.updateExamOperational(examId!, operationalPayload)
      await adminApi.updateExamDraft(examId!, versionPayload)
      if (publish) {
        return adminApi.publishExam(examId!)
      }
      return adminApi.getExam(examId!)
    },
    onSuccess: async (_exam, variables) => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'exams'] })
      await queryClient.invalidateQueries({ queryKey: queryKeys.admin.dashboard })
      notify({
        title: variables.publish ? 'Examination published' : 'Draft saved',
        description: variables.publish
          ? 'Students can now access this examination within its availability window.'
          : 'You can continue editing or publish from the Examinations list.',
        tone: 'success',
      })
      navigate('/admin/exams')
    },
    onError: (err: unknown) => {
      const apiErr = err instanceof ApiError ? err : null
      notify({
        title: 'Unable to save examination',
        description: apiErr?.message ?? 'Check your configuration and try again.',
        tone: 'danger',
      })
    },
  })

  const addQuestion = (q: AdminQuestion) => {
    if (form.questions.some((item) => item.question_public_id === q.id)) return
    setForm((prev) => ({
      ...prev,
      questions: [
        ...prev.questions,
        {
          question_public_id: q.id,
          question_text: q.question_text,
          category_name: q.category?.name ?? null,
          difficulty: q.difficulty,
          marks: 2,
          negative_marks: prev.negative_marking_enabled ? 0.5 : 0,
        },
      ],
    }))
  }

  const removeQuestion = (id: string) => {
    setForm((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => q.question_public_id !== id),
    }))
  }

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= form.questions.length) return
    setForm((prev) => {
      const next = [...prev.questions]
      const current = next[index]
      const swap = next[target]
      if (!current || !swap) return prev
      next[index] = swap
      next[target] = current
      return { ...prev, questions: next }
    })
  }

  if (isEditing && (examQuery.isLoading || draftQuery.isLoading || !hydrated)) {
    return (
      <div className="space-y-6">
        <PageHeader title="Exam Builder" description="Loading examination draft…" />
        <Skeleton className="h-64" />
      </div>
    )
  }

  if (isEditing && (examQuery.error || draftQuery.error)) {
    return (
      <div className="space-y-6">
        <PageHeader title="Exam Builder" description="Unable to load examination draft." />
        <ErrorState error={examQuery.error ?? draftQuery.error} />
      </div>
    )
  }

  const selectedIds = new Set(form.questions.map((q) => q.question_public_id))
  const categories = categoriesQuery.data ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEditing ? `Edit Examination${draftQuery.data ? ` (Draft v${draftQuery.data.version_number})` : ''}` : 'Create Examination'}
        description="Step-by-step versioned examination builder with snapshot preservation."
        actions={
          <Link to="/admin/exams">
            <Button variant="secondary" size="sm">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Examinations
            </Button>
          </Link>
        }
      />

      <nav aria-label="Exam builder steps" className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {STEPS.map((item) => {
          const active = step === item.id
          const completed = step > item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setStep(item.id)}
              aria-current={active ? 'step' : undefined}
              className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-accent bg-accent-soft'
                  : completed
                    ? 'border-border-strong bg-surface'
                    : 'border-border bg-surface hover:border-border-strong'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-xs font-semibold text-ink-muted">Step {item.id}</span>
                {completed && <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" />}
              </div>
              <p className="text-sm font-medium text-ink mt-1">{item.title}</p>
            </button>
          )
        })}
      </nav>

      {step === 1 && (
        <Card>
          <CardHeader>
            <h2 className="text-base font-medium text-ink">Step 1 · Basic Information</h2>
          </CardHeader>
          <CardBody className="space-y-4">
            <FormField
              id="exam-title"
              label="Examination Title"
              required
              hint="Visible to students on the catalog, confirmation screen, and result transcript."
            >
              <Input
                id="exam-title"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g., CS201 Data Structures Midterm"
              />
            </FormField>

            <FormField id="exam-description" label="Summary Description (Optional)">
              <Textarea
                id="exam-description"
                rows={3}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Topics covered, syllabus scope, and target cohort…"
              />
            </FormField>

            <FormField id="exam-instructions" label="Candidate Instructions (Optional)">
              <Textarea
                id="exam-instructions"
                rows={4}
                value={form.instructions}
                onChange={(e) => setForm((p) => ({ ...p, instructions: e.target.value }))}
                placeholder="Rules displayed on the pre-exam briefing screen before the timer begins…"
              />
            </FormField>
          </CardBody>
        </Card>
      )}

      {step === 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <h2 className="text-base font-medium text-ink">Available Active Questions</h2>
              <p className="text-xs text-ink-muted">Add questions from your curated question bank.</p>
            </CardHeader>
            <CardBody className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="relative">
                  <Search className="h-4 w-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <Input
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                    placeholder="Search active questions…"
                    className="pl-9"
                    aria-label="Search bank questions"
                  />
                </div>
                <Select
                  ariaLabel="Filter bank by category"
                  value={bankCategory}
                  onValueChange={setBankCategory}
                  options={[
                    { value: 'all', label: 'All categories' },
                    ...categories.map((c) => ({ value: c.id, label: c.name })),
                  ]}
                />
              </div>

              {bankQuery.isLoading ? (
                <Skeleton className="h-40" />
              ) : (bankQuery.data?.items.length ?? 0) === 0 ? (
                <p className="text-sm text-ink-muted py-6 text-center">
                  No active questions found. Publish questions in the Question Bank first.
                </p>
              ) : (
                <ul className="divide-y divide-border max-h-96 overflow-y-auto">
                  {bankQuery.data?.items.map((q) => {
                    const added = selectedIds.has(q.id)
                    return (
                      <li key={q.id} className="py-3 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm text-ink line-clamp-2">{q.question_text}</p>
                          <div className="flex items-center gap-2 mt-1">
                            {q.category && <span className="text-xs text-ink-muted">{q.category.name}</span>}
                            <Badge tone="neutral">{q.difficulty}</Badge>
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant={added ? 'ghost' : 'secondary'}
                          disabled={added}
                          onClick={() => addQuestion(q)}
                        >
                          {added ? (
                            'Added'
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              Add
                            </>
                          )}
                        </Button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-medium text-ink">Selected Questions ({form.questions.length})</h2>
                <p className="text-xs text-ink-muted">Order determines default presentation sequence.</p>
              </div>
              <Badge tone="accent">{totalMarks} total pts</Badge>
            </CardHeader>
            <CardBody>
              {form.questions.length === 0 ? (
                <p className="text-sm text-ink-muted py-8 text-center">
                  No questions selected yet. Add at least one active question from the left panel.
                </p>
              ) : (
                <ul className="divide-y divide-border max-h-96 overflow-y-auto">
                  {form.questions.map((item, idx) => (
                    <li key={item.question_public_id} className="py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="font-mono text-xs text-ink-muted mr-2">#{idx + 1}</span>
                        <span className="text-sm text-ink">{item.question_text}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={idx === 0}
                          onClick={() => moveQuestion(idx, -1)}
                          aria-label={`Move question ${idx + 1} up`}
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={idx === form.questions.length - 1}
                          onClick={() => moveQuestion(idx, 1)}
                          aria-label={`Move question ${idx + 1} down`}
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-danger hover:text-danger"
                          onClick={() => removeQuestion(item.question_public_id)}
                          aria-label={`Remove question ${idx + 1}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {step === 3 && (
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-medium text-ink">Step 3 · Marks &amp; Negative Marking</h2>
              <p className="text-xs text-ink-muted">Assign mark weights per question and configure pass threshold.</p>
            </div>
            <div className="font-mono text-sm font-semibold text-ink">
              Computed Total: {totalMarks} marks
            </div>
          </CardHeader>
          <CardBody className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                id="exam-pass-marks"
                label="Pass Marks Threshold"
                hint={`Must be between 0 and ${totalMarks}.`}
              >
                <Input
                  id="exam-pass-marks"
                  type="number"
                  min={0}
                  step="0.25"
                  value={form.pass_marks}
                  onChange={(e) => setForm((p) => ({ ...p, pass_marks: Number(e.target.value) || 0 }))}
                />
              </FormField>

              <div className="space-y-2.5 pt-2">
                <Checkbox
                  id="exam-neg-marking"
                  checked={form.negative_marking_enabled}
                  onCheckedChange={(checked) => setForm((p) => ({ ...p, negative_marking_enabled: checked }))}
                  label="Enable negative marking for incorrect responses"
                />
                {form.negative_marking_enabled && (
                  <Checkbox
                    id="exam-floor-zero"
                    checked={form.score_floor_zero}
                    onCheckedChange={(checked) => setForm((p) => ({ ...p, score_floor_zero: checked }))}
                    label="Floor total exam score at 0 (prevent negative final score)"
                  />
                )}
              </div>
            </div>

            {form.questions.length === 0 ? (
              <p className="text-sm text-ink-muted py-4">Return to Step 2 to select questions first.</p>
            ) : (
              <div className="space-y-2">
                {form.questions.map((item, idx) => (
                  <div
                    key={item.question_public_id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center rounded-md border border-border p-3"
                  >
                    <div className="sm:col-span-6 text-sm text-ink">
                      <span className="font-mono text-xs text-ink-muted mr-2">#{idx + 1}</span>
                      {item.question_text}
                    </div>
                    <div className="sm:col-span-3">
                      <FormField id={`q-marks-${idx}`} label="Marks">
                        <Input
                          id={`q-marks-${idx}`}
                          type="number"
                          min={0.25}
                          step="0.25"
                          value={item.marks}
                          onChange={(e) => {
                            const val = Math.max(0.25, Number(e.target.value) || 0.25)
                            setForm((p) => ({
                              ...p,
                              questions: p.questions.map((q, i) => (i === idx ? { ...q, marks: val } : q)),
                            }))
                          }}
                        />
                      </FormField>
                    </div>
                    {form.negative_marking_enabled && (
                      <div className="sm:col-span-3">
                        <FormField id={`q-neg-${idx}`} label="Penalty">
                          <Input
                            id={`q-neg-${idx}`}
                            type="number"
                            min={0}
                            step="0.25"
                            value={item.negative_marks}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0)
                              setForm((p) => ({
                                ...p,
                                questions: p.questions.map((q, i) =>
                                  i === idx ? { ...q, negative_marks: val } : q,
                                ),
                              }))
                            }}
                          />
                        </FormField>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {step === 4 && (
        <Card>
          <CardHeader>
            <h2 className="text-base font-medium text-ink">Step 4 · Timing, Availability &amp; Policies</h2>
          </CardHeader>
          <CardBody className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField id="exam-duration" label="Duration (Minutes)" required>
                <Input
                  id="exam-duration"
                  type="number"
                  min={1}
                  max={600}
                  value={form.duration_minutes}
                  onChange={(e) => setForm((p) => ({ ...p, duration_minutes: Math.max(1, Number(e.target.value) || 1) }))}
                />
              </FormField>

              <FormField id="exam-max-attempts" label="Maximum Attempts Per Student" required>
                <Input
                  id="exam-max-attempts"
                  type="number"
                  min={1}
                  max={20}
                  value={form.max_attempts}
                  onChange={(e) => setForm((p) => ({ ...p, max_attempts: Math.max(1, Number(e.target.value) || 1) }))}
                />
              </FormField>

              <FormField id="exam-from" label="Available From (Optional)">
                <Input
                  id="exam-from"
                  type="datetime-local"
                  value={form.available_from}
                  onChange={(e) => setForm((p) => ({ ...p, available_from: e.target.value }))}
                />
              </FormField>

              <FormField id="exam-until" label="Available Until (Optional)">
                <Input
                  id="exam-until"
                  type="datetime-local"
                  value={form.available_until}
                  onChange={(e) => setForm((p) => ({ ...p, available_until: e.target.value }))}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border">
              <FormField id="exam-release-policy" label="Result Release Policy">
                <Select
                  id="exam-release-policy"
                  value={form.result_release_policy}
                  onValueChange={(val) =>
                    setForm((p) => ({ ...p, result_release_policy: val as ResultReleasePolicy }))
                  }
                  options={[
                    { value: 'immediate', label: 'Immediate upon submission' },
                    { value: 'after_exam_closes', label: 'After examination closes' },
                    { value: 'manual', label: 'Manual instructor release' },
                  ]}
                />
              </FormField>

              <div className="space-y-2.5 pt-1">
                <Checkbox
                  id="exam-shuffle-q"
                  checked={form.shuffle_questions}
                  onCheckedChange={(checked) => setForm((p) => ({ ...p, shuffle_questions: checked }))}
                  label="Shuffle question order per attempt"
                />
                <Checkbox
                  id="exam-shuffle-o"
                  checked={form.shuffle_options}
                  onCheckedChange={(checked) => setForm((p) => ({ ...p, shuffle_options: checked }))}
                  label="Shuffle A–D option order per attempt"
                />
                <Checkbox
                  id="exam-hard-cutoff"
                  checked={form.hard_cutoff}
                  onCheckedChange={(checked) => setForm((p) => ({ ...p, hard_cutoff: checked }))}
                  label="Enforce hard cutoff at window close"
                />
                <Checkbox
                  id="exam-show-score"
                  checked={form.show_score_after_submission}
                  onCheckedChange={(checked) => setForm((p) => ({ ...p, show_score_after_submission: checked }))}
                  label="Display score summary immediately when policy permits"
                />
                <Checkbox
                  id="exam-show-keys"
                  checked={form.show_correct_answers}
                  onCheckedChange={(checked) => setForm((p) => ({ ...p, show_correct_answers: checked }))}
                  label="Allow student review of correct answer keys after release"
                />
              </div>
            </div>
          </CardBody>
        </Card>
      )}

      {step === 5 && (
        <Card>
          <CardHeader>
            <h2 className="text-base font-medium text-ink">Step 5 · Review &amp; Publish</h2>
            <p className="text-xs text-ink-muted">
              Publishing creates an immutable examination snapshot version. Any future changes will open a new version.
            </p>
          </CardHeader>
          <CardBody className="space-y-5">
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-md bg-surface-subtle p-4 border border-border">
              <div>
                <dt className="text-xs text-ink-muted">Title</dt>
                <dd className="text-sm font-medium text-ink mt-0.5">{form.title || 'Untitled'}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Questions</dt>
                <dd className="text-sm font-mono font-medium text-ink mt-0.5">{form.questions.length}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Total / Pass Marks</dt>
                <dd className="text-sm font-mono font-medium text-ink mt-0.5">
                  {totalMarks} / {form.pass_marks}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Duration</dt>
                <dd className="text-sm font-mono font-medium text-ink mt-0.5">{form.duration_minutes} mins</dd>
              </div>
            </dl>

            <ul className="space-y-2">
              {validationChecks.map((check) => (
                <li key={check.label} className="flex items-center gap-2.5 text-sm">
                  {check.passed ? (
                    <CheckCircle2 className="h-4 w-4 text-success shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-danger shrink-0" aria-hidden="true" />
                  )}
                  <span className={check.passed ? 'text-ink' : 'text-danger font-medium'}>{check.label}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-border">
              <Button
                type="button"
                variant="secondary"
                disabled={saveMutation.isPending || form.title.trim().length < 3}
                onClick={() => saveMutation.mutate({ publish: false })}
              >
                Save as Draft
              </Button>
              <Button
                type="button"
                disabled={!readyToPublish}
                loading={saveMutation.isPending}
                onClick={() => saveMutation.mutate({ publish: true })}
              >
                Publish Examination
              </Button>
            </div>
          </CardBody>
        </Card>
      )}

      <div className="flex items-center justify-between pt-2">
        <Button
          type="button"
          variant="secondary"
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1))}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Previous
        </Button>

        {step < 5 && (
          <Button type="button" onClick={() => setStep((s) => Math.min(5, s + 1))}>
            Next Step
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  )
}
