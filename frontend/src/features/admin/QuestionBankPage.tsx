import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  BookMarked,
  Download,
  FolderCog,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react'
import { useState } from 'react'
import type { ChangeEvent } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import {
  Badge,
  Button,
  Card,
  CardBody,
  Dialog,
  DialogContent,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Textarea,
  useToast,
} from '@/components/ui'
import { ApiError } from '@/lib/api/error'
import { queryKeys } from '@/lib/query/keys'
import { useIsCompactViewport } from '@/lib/ui/useIsCompactViewport'
import { adminApi } from './api'
import type { AdminCategory, AdminQuestion, CsvImportReport, Difficulty } from './api'

const questionSchema = z.object({
  category_id: z.string().min(1, 'Select a category'),
  question_text: z.string().trim().min(5, 'Question prompt must be at least 5 characters'),
  option_a: z.string().trim().min(1, 'Option A is required'),
  option_b: z.string().trim().min(1, 'Option B is required'),
  option_c: z.string().trim().min(1, 'Option C is required'),
  option_d: z.string().trim().min(1, 'Option D is required'),
  correct_answer: z.enum(['A', 'B', 'C', 'D']),
  explanation: z.string().optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  status: z.enum(['draft', 'active']),
})

type QuestionFormValues = z.infer<typeof questionSchema>

const categorySchema = z.object({
  name: z.string().trim().min(2, 'Category name must be at least 2 characters').max(100),
  description: z.string().max(500).optional(),
})

type CategoryFormValues = z.infer<typeof categorySchema>

function difficultyTone(difficulty: Difficulty): 'success' | 'warning' | 'danger' {
  if (difficulty === 'easy') return 'success'
  if (difficulty === 'medium') return 'warning'
  return 'danger'
}

function statusTone(status: AdminQuestion['status']): 'success' | 'neutral' | 'warning' {
  if (status === 'active') return 'success'
  if (status === 'draft') return 'warning'
  return 'neutral'
}

export function QuestionBankPage() {
  const queryClient = useQueryClient()
  const { notify } = useToast()
  const isCompact = useIsCompactViewport()

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [difficultyFilter, setDifficultyFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  const [categoriesModalOpen, setCategoriesModalOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<AdminCategory | null>(null)

  const [questionModalOpen, setQuestionModalOpen] = useState(false)
  const [editingQuestion, setEditingQuestion] = useState<AdminQuestion | null>(null)
  const [deletingQuestion, setDeletingQuestion] = useState<AdminQuestion | null>(null)

  const [importModalOpen, setImportModalOpen] = useState(false)
  const [csvFile, setCsvFile] = useState<File | null>(null)
  const [csvText, setCsvText] = useState('')
  const [importReport, setImportReport] = useState<CsvImportReport | null>(null)
  const [exportingCsv, setExportingCsv] = useState(false)

  const filters = {
    page,
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(categoryFilter !== 'all' ? { category_id: categoryFilter } : {}),
    ...(difficultyFilter !== 'all' ? { difficulty: difficultyFilter } : {}),
    ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
  }

  const categoriesQuery = useQuery({
    queryKey: queryKeys.admin.categories,
    queryFn: ({ signal }) => adminApi.listCategories(signal),
  })

  const questionsQuery = useQuery({
    queryKey: queryKeys.admin.questions(filters),
    queryFn: ({ signal }) => adminApi.listQuestions(filters, signal),
  })

  const questionForm = useForm<QuestionFormValues>({
    resolver: zodResolver(questionSchema),
    defaultValues: {
      category_id: '',
      question_text: '',
      option_a: '',
      option_b: '',
      option_c: '',
      option_d: '',
      correct_answer: 'A',
      explanation: '',
      difficulty: 'medium',
      status: 'active',
    },
  })

  const categoryForm = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: '', description: '' },
  })

  const invalidateBank = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'questions'] })
    await queryClient.invalidateQueries({ queryKey: queryKeys.admin.categories })
    await queryClient.invalidateQueries({ queryKey: queryKeys.admin.dashboard })
  }

  const saveCategoryMutation = useMutation({
    mutationFn: async (values: CategoryFormValues) => {
      if (editingCategory) {
        return adminApi.updateCategory(editingCategory.id, {
          name: values.name,
          description: values.description || null,
        })
      }
      return adminApi.createCategory({
        name: values.name,
        ...(values.description ? { description: values.description } : {}),
      })
    },
    onSuccess: async () => {
      await invalidateBank()
      notify({
        title: editingCategory ? 'Category updated' : 'Category created',
        tone: 'success',
      })
      setEditingCategory(null)
      categoryForm.reset({ name: '', description: '' })
    },
    onError: (err: unknown) => {
      const apiErr = err instanceof ApiError ? err : null
      notify({ title: 'Category error', description: apiErr?.message ?? 'Unable to save category.', tone: 'danger' })
    },
  })

  const deleteCategoryMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteCategory(id),
    onSuccess: async () => {
      await invalidateBank()
      notify({ title: 'Category deleted', tone: 'success' })
    },
    onError: (err: unknown) => {
      const apiErr = err instanceof ApiError ? err : null
      notify({
        title: 'Cannot delete category',
        description: apiErr?.message ?? 'Remove or reassign questions in this category first.',
        tone: 'danger',
      })
    },
  })

  const saveQuestionMutation = useMutation({
    mutationFn: async (values: QuestionFormValues) => {
      const payload = {
        ...values,
        explanation: values.explanation?.trim() ? values.explanation.trim() : null,
      }
      if (editingQuestion) {
        return adminApi.updateQuestion(editingQuestion.id, payload)
      }
      return adminApi.createQuestion(payload)
    },
    onSuccess: async () => {
      await invalidateBank()
      notify({
        title: editingQuestion ? 'Question updated' : 'Question created',
        tone: 'success',
      })
      setQuestionModalOpen(false)
      setEditingQuestion(null)
    },
    onError: (err: unknown) => {
      const apiErr = err instanceof ApiError ? err : null
      if (apiErr?.fieldErrors) {
        for (const [key, messages] of Object.entries(apiErr.fieldErrors)) {
          if (messages[0] && key in questionForm.getValues()) {
            questionForm.setError(key as keyof QuestionFormValues, { message: messages[0] })
          }
        }
      }
      notify({ title: 'Failed to save question', description: apiErr?.message ?? 'Check fields and retry.', tone: 'danger' })
    },
  })

  const toggleArchiveMutation = useMutation({
    mutationFn: async (question: AdminQuestion) => {
      if (question.status === 'archived') {
        return adminApi.restoreQuestion(question.id)
      }
      return adminApi.archiveQuestion(question.id)
    },
    onSuccess: async (updated) => {
      await invalidateBank()
      notify({
        title: updated.status === 'archived' ? 'Question archived' : 'Question restored',
        tone: 'success',
      })
    },
    onError: (err: unknown) => {
      const apiErr = err instanceof ApiError ? err : null
      notify({ title: 'Action failed', description: apiErr?.message ?? 'Unable to update status.', tone: 'danger' })
    },
  })

  const deleteQuestionMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteQuestion(id),
    onSuccess: async () => {
      await invalidateBank()
      setDeletingQuestion(null)
      notify({ title: 'Question permanently deleted', tone: 'success' })
    },
    onError: (err: unknown) => {
      const apiErr = err instanceof ApiError ? err : null
      notify({
        title: 'Deletion blocked',
        description: apiErr?.message ?? 'Questions referenced by an examination version must be archived instead.',
        tone: 'danger',
      })
      setDeletingQuestion(null)
    },
  })

  const importCsvMutation = useMutation({
    mutationFn: ({ file, csv, dryRun }: { file?: File | null; csv?: string; dryRun: boolean }) =>
      adminApi.importQuestionsCsv({ file, csv, dryRun }),
    onSuccess: async (report) => {
      setImportReport(report)
      if (!report.dry_run) {
        await invalidateBank()
        notify({
          title: `Imported ${report.imported_count} question(s)`,
          tone: 'success',
        })
        setImportModalOpen(false)
        setCsvFile(null)
        setCsvText('')
        setImportReport(null)
      }
    },
    onError: (err: unknown) => {
      const apiErr = err instanceof ApiError ? err : null
      notify({
        title: 'CSV import failed',
        description: apiErr?.message ?? 'Check CSV formatting and try Dry Run validation.',
        tone: 'danger',
      })
    },
  })

  const handleCsvFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) {
      setCsvFile(null)
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      notify({
        title: 'CSV file too large',
        description: 'Maximum CSV file size is 2 MB.',
        tone: 'danger',
      })
      event.target.value = ''
      setCsvFile(null)
      return
    }
    const text = await file.text()
    setCsvFile(file)
    setCsvText(text)
    setImportReport(null)
  }

  const handleExportCsv = async () => {
    setExportingCsv(true)
    try {
      await adminApi.exportQuestionsCsv({
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(categoryFilter !== 'all' ? { category_id: categoryFilter } : {}),
        ...(difficultyFilter !== 'all' ? { difficulty: difficultyFilter } : {}),
        ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
      })
      notify({ title: 'Question bank CSV downloaded', tone: 'success' })
    } catch (err: unknown) {
      const apiErr = err instanceof ApiError ? err : null
      notify({ title: 'Export failed', description: apiErr?.message ?? 'Unable to export CSV.', tone: 'danger' })
    } finally {
      setExportingCsv(false)
    }
  }

  const openCreateQuestion = () => {
    const firstCategoryId = categoriesQuery.data?.[0]?.id ?? ''
    setEditingQuestion(null)
    questionForm.reset({
      category_id: firstCategoryId,
      question_text: '',
      option_a: '',
      option_b: '',
      option_c: '',
      option_d: '',
      correct_answer: 'A',
      explanation: '',
      difficulty: 'medium',
      status: 'active',
    })
    setQuestionModalOpen(true)
  }

  const openEditQuestion = (q: AdminQuestion) => {
    setEditingQuestion(q)
    questionForm.reset({
      category_id: q.category?.id ?? '',
      question_text: q.question_text,
      option_a: q.option_a,
      option_b: q.option_b,
      option_c: q.option_c,
      option_d: q.option_d,
      correct_answer: q.correct_answer,
      explanation: q.explanation ?? '',
      difficulty: q.difficulty,
      status: q.status === 'archived' ? 'draft' : q.status,
    })
    setQuestionModalOpen(true)
  }

  const categories = categoriesQuery.data ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Question Bank"
        description="Author, categorize, and curate multiple-choice questions for versioned examinations."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              loading={exportingCsv}
              onClick={() => void handleExportCsv()}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setImportReport(null)
                setImportModalOpen(true)
              }}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Import CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setEditingCategory(null)
                categoryForm.reset({ name: '', description: '' })
                setCategoriesModalOpen(true)
              }}
            >
              <FolderCog className="h-4 w-4" aria-hidden="true" />
              Manage Categories
            </Button>
            <Button size="sm" onClick={openCreateQuestion} disabled={categories.length === 0}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Question
            </Button>
          </div>
        }
      />

      {categoriesQuery.data && categories.length === 0 && (
        <Card>
          <CardBody className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-ink">Create a subject category first</p>
              <p className="text-xs text-ink-muted">Every question must belong to a subject category before it can be authored.</p>
            </div>
            <Button size="sm" onClick={() => setCategoriesModalOpen(true)}>
              Create Category
            </Button>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardBody>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="h-4 w-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Search question prompt…"
                className="pl-9"
                aria-label="Search questions"
              />
            </div>

            <Select
              ariaLabel="Filter by category"
              value={categoryFilter}
              onValueChange={(val) => {
                setCategoryFilter(val)
                setPage(1)
              }}
              options={[
                { value: 'all', label: 'All categories' },
                ...categories.map((cat) => ({ value: cat.id, label: cat.name })),
              ]}
            />

            <Select
              ariaLabel="Filter by difficulty"
              value={difficultyFilter}
              onValueChange={(val) => {
                setDifficultyFilter(val)
                setPage(1)
              }}
              options={[
                { value: 'all', label: 'All difficulties' },
                { value: 'easy', label: 'Easy' },
                { value: 'medium', label: 'Medium' },
                { value: 'hard', label: 'Hard' },
              ]}
            />

            <Select
              ariaLabel="Filter by status"
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val)
                setPage(1)
              }}
              options={[
                { value: 'all', label: 'All statuses' },
                { value: 'active', label: 'Active' },
                { value: 'draft', label: 'Draft' },
                { value: 'archived', label: 'Archived' },
              ]}
            />
          </div>
        </CardBody>
      </Card>

      {questionsQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      ) : questionsQuery.error || !questionsQuery.data ? (
        <ErrorState error={questionsQuery.error} onRetry={() => void questionsQuery.refetch()} />
      ) : questionsQuery.data.items.length === 0 ? (
        <EmptyState
          icon={<BookMarked className="h-5 w-5" />}
          title="No questions match the current filters"
          description="Create a new MCQ item or clear your active filters to browse the bank."
          action={
            categories.length > 0 ? (
              <Button size="sm" onClick={openCreateQuestion}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Question
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardBody className="p-0">
            {isCompact ? (
              <ul className="divide-y divide-border">
                {questionsQuery.data.items.map((q) => (
                  <li key={q.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-medium text-sm text-ink line-clamp-3">{q.question_text}</p>
                      <Badge tone={statusTone(q.status)} className="shrink-0">
                        {q.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-muted truncate">
                      A: {q.option_a} · B: {q.option_b}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-ink-muted">{q.category?.name ?? 'Uncategorized'}</span>
                      <Badge tone={difficultyTone(q.difficulty)}>{q.difficulty}</Badge>
                      <span className="font-mono font-semibold text-ink">Key: {q.correct_answer}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1 pt-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditQuestion(q)}
                        aria-label={`Edit question ${q.question_text.slice(0, 24)}`}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleArchiveMutation.mutate(q)}
                        disabled={toggleArchiveMutation.isPending}
                        aria-label={q.status === 'archived' ? 'Restore question' : 'Archive question'}
                      >
                        {q.status === 'archived' ? (
                          <>
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            Restore
                          </>
                        ) : (
                          <>
                            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                            Archive
                          </>
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeletingQuestion(q)}
                        aria-label="Delete question"
                        className="text-danger hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Table className="table-fixed">
                <TableHead>
                  <TableRow>
                    <TableHeaderCell className="w-[38%]">Question</TableHeaderCell>
                    <TableHeaderCell className="w-[18%]">Category</TableHeaderCell>
                    <TableHeaderCell className="w-[11%]">Difficulty</TableHeaderCell>
                    <TableHeaderCell className="w-[8%]">Key</TableHeaderCell>
                    <TableHeaderCell className="w-[10%]">Status</TableHeaderCell>
                    <TableHeaderCell className="w-[15%] text-right">Actions</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {questionsQuery.data.items.map((q) => (
                    <TableRow key={q.id}>
                      <TableCell>
                        <p className="font-medium text-ink line-clamp-2 break-words">{q.question_text}</p>
                        <p className="text-xs text-ink-muted mt-0.5 truncate">
                          A: {q.option_a} · B: {q.option_b}
                        </p>
                      </TableCell>
                      <TableCell className="text-ink-muted">
                        <span className="block truncate">{q.category?.name ?? '—'}</span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge tone={difficultyTone(q.difficulty)}>{q.difficulty}</Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <span className="font-mono text-xs font-semibold text-ink">{q.correct_answer}</span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge tone={statusTone(q.status)}>{q.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-0.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditQuestion(q)}
                            aria-label={`Edit question ${q.question_text.slice(0, 24)}`}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleArchiveMutation.mutate(q)}
                            disabled={toggleArchiveMutation.isPending}
                            aria-label={q.status === 'archived' ? 'Restore question' : 'Archive question'}
                            title={q.status === 'archived' ? 'Restore question' : 'Archive question'}
                          >
                            {q.status === 'archived' ? (
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeletingQuestion(q)}
                            aria-label="Delete question"
                            title="Delete question"
                            className="text-danger hover:text-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <div className="p-4 border-t border-border">
              <Pagination
                page={questionsQuery.data.pagination.current_page}
                lastPage={questionsQuery.data.pagination.last_page}
                total={questionsQuery.data.pagination.total}
                onPageChange={setPage}
              />
            </div>
          </CardBody>
        </Card>
      )}

      <Dialog open={categoriesModalOpen} onOpenChange={setCategoriesModalOpen}>
        <DialogContent
          title="Question Categories"
          description="Organize your MCQ bank by subject or syllabus module."
          className="max-w-xl"
        >
          <div className="space-y-5">
            <form
              onSubmit={categoryForm.handleSubmit((vals) => saveCategoryMutation.mutate(vals))}
              className="space-y-3 rounded-md border border-border bg-surface-subtle p-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField
                  id="cat-name"
                  label={editingCategory ? 'Edit Category Name' : 'New Category Name'}
                  required
                  error={categoryForm.formState.errors.name?.message}
                >
                  <Input
                    id="cat-name"
                    placeholder="e.g., Data Structures"
                    hasError={Boolean(categoryForm.formState.errors.name)}
                    {...categoryForm.register('name')}
                  />
                </FormField>
                <FormField
                  id="cat-desc"
                  label="Description"
                  error={categoryForm.formState.errors.description?.message}
                >
                  <Input
                    id="cat-desc"
                    placeholder="Optional notes"
                    {...categoryForm.register('description')}
                  />
                </FormField>
              </div>
              <div className="flex items-center justify-end gap-2">
                {editingCategory && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingCategory(null)
                      categoryForm.reset({ name: '', description: '' })
                    }}
                  >
                    Cancel Edit
                  </Button>
                )}
                <Button type="submit" size="sm" loading={saveCategoryMutation.isPending}>
                  {editingCategory ? 'Update Category' : 'Add Category'}
                </Button>
              </div>
            </form>

            {categories.length === 0 ? (
              <p className="text-sm text-ink-muted text-center py-4">No categories created yet.</p>
            ) : (
              <ul className="divide-y divide-border max-h-64 overflow-y-auto">
                {categories.map((cat) => (
                  <li key={cat.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-ink">{cat.name}</p>
                      <p className="text-xs text-ink-muted">
                        {cat.questions_count ?? 0} questions{cat.description ? ` · ${cat.description}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditingCategory(cat)
                          categoryForm.reset({ name: cat.name, description: cat.description ?? '' })
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-danger hover:text-danger"
                        onClick={() => deleteCategoryMutation.mutate(cat.id)}
                        disabled={deleteCategoryMutation.isPending}
                      >
                        Delete
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={questionModalOpen} onOpenChange={setQuestionModalOpen}>
        <DialogContent
          title={editingQuestion ? 'Edit Question' : 'Create Question'}
          description="Published examination snapshots remain immutable even if a bank question is later updated."
          className="max-w-2xl"
        >
          <form
            onSubmit={questionForm.handleSubmit((vals) => saveQuestionMutation.mutate(vals))}
            className="space-y-4 max-h-[75vh] overflow-y-auto pr-1"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField
                id="q-category"
                label="Category"
                required
                error={questionForm.formState.errors.category_id?.message}
              >
                <Controller
                  control={questionForm.control}
                  name="category_id"
                  render={({ field }) => (
                    <Select
                      id="q-category"
                      value={field.value}
                      onValueChange={field.onChange}
                      options={categories.map((cat) => ({ value: cat.id, label: cat.name }))}
                      hasError={Boolean(questionForm.formState.errors.category_id)}
                    />
                  )}
                />
              </FormField>

              <FormField
                id="q-difficulty"
                label="Difficulty"
                required
                error={questionForm.formState.errors.difficulty?.message}
              >
                <Controller
                  control={questionForm.control}
                  name="difficulty"
                  render={({ field }) => (
                    <Select
                      id="q-difficulty"
                      value={field.value}
                      onValueChange={field.onChange}
                      options={[
                        { value: 'easy', label: 'Easy' },
                        { value: 'medium', label: 'Medium' },
                        { value: 'hard', label: 'Hard' },
                      ]}
                    />
                  )}
                />
              </FormField>

              <FormField
                id="q-status"
                label="Status"
                required
                error={questionForm.formState.errors.status?.message}
              >
                <Controller
                  control={questionForm.control}
                  name="status"
                  render={({ field }) => (
                    <Select
                      id="q-status"
                      value={field.value}
                      onValueChange={field.onChange}
                      options={[
                        { value: 'active', label: 'Active' },
                        { value: 'draft', label: 'Draft' },
                      ]}
                    />
                  )}
                />
              </FormField>
            </div>

            <FormField
              id="q-text"
              label="Question Prompt"
              required
              error={questionForm.formState.errors.question_text?.message}
            >
              <Textarea
                id="q-text"
                rows={3}
                placeholder="Enter the multiple-choice question prompt…"
                hasError={Boolean(questionForm.formState.errors.question_text)}
                {...questionForm.register('question_text')}
              />
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(['a', 'b', 'c', 'd'] as const).map((letter) => {
                const fieldKey = `option_${letter}` as const
                const upper = letter.toUpperCase()
                return (
                  <FormField
                    key={letter}
                    id={`q-${fieldKey}`}
                    label={`Option ${upper}`}
                    required
                    error={questionForm.formState.errors[fieldKey]?.message}
                  >
                    <Input
                      id={`q-${fieldKey}`}
                      placeholder={`Answer choice ${upper}`}
                      hasError={Boolean(questionForm.formState.errors[fieldKey])}
                      {...questionForm.register(fieldKey)}
                    />
                  </FormField>
                )
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField
                id="q-correct"
                label="Correct Option"
                required
                error={questionForm.formState.errors.correct_answer?.message}
              >
                <Controller
                  control={questionForm.control}
                  name="correct_answer"
                  render={({ field }) => (
                    <Select
                      id="q-correct"
                      value={field.value}
                      onValueChange={field.onChange}
                      options={[
                        { value: 'A', label: 'Option A' },
                        { value: 'B', label: 'Option B' },
                        { value: 'C', label: 'Option C' },
                        { value: 'D', label: 'Option D' },
                      ]}
                    />
                  )}
                />
              </FormField>

              <div className="sm:col-span-2">
                <FormField
                  id="q-explanation"
                  label="Explanation (Optional)"
                  hint="Shown in student post-exam review only when answer release is permitted."
                  error={questionForm.formState.errors.explanation?.message}
                >
                  <Input
                    id="q-explanation"
                    placeholder="Why the correct option is accurate…"
                    {...questionForm.register('explanation')}
                  />
                </FormField>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" onClick={() => setQuestionModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saveQuestionMutation.isPending}>
                {editingQuestion ? 'Save Changes' : 'Create Question'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deletingQuestion)} onOpenChange={(open) => !open && setDeletingQuestion(null)}>
        <DialogContent
          title="Delete Question"
          description="Questions already linked to an examination version cannot be hard-deleted and must be archived instead."
        >
          <div className="space-y-4">
            <p className="text-sm text-ink">{deletingQuestion?.question_text}</p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDeletingQuestion(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={deleteQuestionMutation.isPending}
                onClick={() => deletingQuestion && deleteQuestionMutation.mutate(deletingQuestion.id)}
              >
                Delete Question
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={importModalOpen} onOpenChange={setImportModalOpen}>
        <DialogContent
          title="Import Questions from CSV"
          description="Required columns: category, question_text, option_a, option_b, option_c, option_d, correct_answer. Always validate with Dry Run before committing."
          className="max-w-2xl"
        >
          <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-ink">
                Upload .csv file
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => void handleCsvFileChange(e)}
                  className="mt-1 block text-xs text-ink-muted file:mr-3 file:rounded-md file:border file:border-border-strong file:bg-surface-subtle file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-ink"
                />
              </label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setCsvFile(null)
                  setCsvText(
                    'category,question_text,option_a,option_b,option_c,option_d,correct_answer,difficulty,status,explanation\n' +
                      'Software Engineering,"Which HTTP method is idempotent for full resource updates?",POST,PUT,PATCH,CONNECT,B,medium,active,"PUT replaces the target resource idempotently."',
                  )
                  setImportReport(null)
                }}
              >
                Load Sample CSV
              </Button>
            </div>

            <FormField id="csv-raw" label="CSV Content" required>
              <Textarea
                id="csv-raw"
                rows={6}
                className="font-mono text-xs"
                value={csvText}
                onChange={(e) => {
                  setCsvFile(null)
                  setCsvText(e.target.value)
                  setImportReport(null)
                }}
                placeholder="Paste RFC 4180 CSV content or upload a file above…"
              />
            </FormField>

            {importReport && (
              <div className="rounded-md border border-border bg-surface-subtle p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
                  <Badge tone="neutral">Total: {importReport.total_rows}</Badge>
                  <Badge tone="success">Valid: {importReport.valid_count}</Badge>
                  <Badge tone={importReport.error_count > 0 ? 'danger' : 'neutral'}>
                    Errors: {importReport.error_count}
                  </Badge>
                  <Badge tone={importReport.duplicate_count > 0 ? 'warning' : 'neutral'}>
                    Duplicates: {importReport.duplicate_count}
                  </Badge>
                </div>

                {importReport.errors.length > 0 && (
                  <ul className="space-y-1 text-xs text-danger">
                    {importReport.errors.map((errItem) => (
                      <li key={errItem.row}>
                        Row {errItem.row}: {errItem.message}
                      </li>
                    ))}
                  </ul>
                )}

                {importReport.preview.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-ink">Valid Row Preview</p>
                    <ul className="divide-y divide-border text-xs text-ink-muted max-h-32 overflow-y-auto">
                      {importReport.preview.map((item) => (
                        <li key={item.row} className="py-1">
                          <span className="font-mono text-ink">#{item.row} [{item.category}]</span> {item.question_text}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" onClick={() => setImportModalOpen(false)}>
                Close
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={!csvFile && csvText.trim().length === 0}
                loading={importCsvMutation.isPending}
                onClick={() =>
                  importCsvMutation.mutate(
                    csvFile ? { file: csvFile, dryRun: true } : { csv: csvText, dryRun: true },
                  )
                }
              >
                Validate (Dry Run)
              </Button>
              <Button
                type="button"
                disabled={!importReport || importReport.valid_count === 0 || importReport.error_count > 0}
                loading={importCsvMutation.isPending}
                onClick={() =>
                  importCsvMutation.mutate(
                    csvFile ? { file: csvFile, dryRun: false } : { csv: csvText, dryRun: false },
                  )
                }
              >
                Commit Import
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
