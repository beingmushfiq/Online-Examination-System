import { useState } from 'react'
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  Dialog,
  DialogContent,
  DialogTrigger,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  PageHeader,
  Progress,
  RadioOptionGroup,
  Select,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  Tooltip,
  useToast,
} from '@/components/ui'

export function UiGalleryPage() {
  const [selectVal, setSelectVal] = useState('medium')
  const [checked, setChecked] = useState(true)
  const [choice, setChoice] = useState<string | null>('B')
  const { notify } = useToast()

  return (
    <div className="min-h-screen bg-canvas py-10 px-4 sm:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <PageHeader
          title="Editorial Design System Gallery"
          description="Development-only reference showcasing Phase 1 tokens, typography, and WCAG 2.2 AA Radix primitives."
        />

        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold">Buttons, Badges & Toast</h2>
          </CardHeader>
          <CardBody className="flex flex-wrap items-center gap-3">
            <Button onClick={() => notify({ title: 'Saved cleanly', description: 'Toast primitive works.', tone: 'success' })}>
              Primary Action
            </Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
            <Button loading>Saving</Button>
            <Badge tone="neutral">Neutral</Badge>
            <Badge tone="accent">Published</Badge>
            <Badge tone="success">Passed</Badge>
            <Badge tone="warning">Pending</Badge>
            <Badge tone="danger">Suspended</Badge>
            <Tooltip content="Keyboard-accessible tooltip">
              <Button variant="secondary" size="sm">
                Hover / Focus Tooltip
              </Button>
            </Tooltip>
          </CardBody>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <h2 className="text-base font-semibold">Form Controls</h2>
            </CardHeader>
            <CardBody className="space-y-4">
              <FormField id="gal-input" label="Exam Title" required hint="Displayed to students before start.">
                <Input id="gal-input" placeholder="Data Structures Midterm" />
              </FormField>
              <FormField id="gal-select" label="Difficulty">
                <Select
                  id="gal-select"
                  value={selectVal}
                  onValueChange={setSelectVal}
                  options={[
                    { value: 'easy', label: 'Easy' },
                    { value: 'medium', label: 'Medium' },
                    { value: 'hard', label: 'Hard' },
                  ]}
                />
              </FormField>
              <FormField id="gal-area" label="Instructions">
                <Textarea id="gal-area" placeholder="Read each question carefully..." />
              </FormField>
              <Checkbox id="gal-check" label="Shuffle answer options" checked={checked} onCheckedChange={setChecked} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="text-base font-semibold">Exam MCQ Radio Group & Progress</h2>
            </CardHeader>
            <CardBody className="space-y-5">
              <Progress value={65} label="Exam progress" />
              <RadioOptionGroup
                ariaLabel="Sample MCQ question"
                value={choice}
                onValueChange={setChoice}
                options={[
                  { value: 'A', badge: 'A', label: 'O(n log n) worst-case time complexity' },
                  { value: 'B', badge: 'B', label: 'O(1) average hash-table lookup' },
                  { value: 'C', badge: 'C', label: 'O(V + E) breadth-first traversal' },
                  { value: 'D', badge: 'D', label: 'O(log n) balanced tree insertion' },
                ]}
              />
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="secondary">Open Confirmation Dialog</Button>
                </DialogTrigger>
                <DialogContent title="Submit Examination?" description="You have 12 of 12 questions answered.">
                  <p className="text-sm text-ink-muted">Once submitted, answers cannot be modified.</p>
                </DialogContent>
              </Dialog>
            </CardBody>
          </Card>
        </div>

        <Tabs defaultValue="states">
          <TabsList>
            <TabsTrigger value="states">Error & Empty States</TabsTrigger>
            <TabsTrigger value="skeleton">Skeletons</TabsTrigger>
          </TabsList>
          <TabsContent value="states" className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ErrorState kind="network" requestId="550e8400-e29b-41d4-a716-446655440000" onRetry={() => {}} />
            <EmptyState title="No examinations scheduled" description="New published exams will appear automatically." />
          </TabsContent>
          <TabsContent value="skeleton" className="space-y-3">
            <Skeleton className="h-8 w-1/3" />
            <Skeleton className="h-24 w-full" />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
