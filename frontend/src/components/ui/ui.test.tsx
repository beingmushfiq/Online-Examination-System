import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import {
  AnimatedNumber,
  Avatar,
  Button,
  CopyButton,
  Dialog,
  DialogContent,
  DialogTrigger,
  ErrorState,
  FormField,
  Input,
  PasswordInput,
  RadioOptionGroup,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from './index'

describe('Design system UI primitives', () => {
  it('disables Button and sets aria-busy when loading', () => {
    render(<Button loading>Submitting</Button>)
    const btn = screen.getByRole('button', { name: 'Submitting' })
    expect(btn).toBeDisabled()
    expect(btn).toHaveAttribute('aria-busy', 'true')
  })

  it('links FormField label and renders error alert', () => {
    render(
      <FormField id="email-field" label="Email" required error="Email is required.">
        <Input id="email-field" hasError />
      </FormField>,
    )
    expect(screen.getByLabelText(/Email/)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('Email is required.')
  })

  it('allows selecting an MCQ choice in RadioOptionGroup', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <RadioOptionGroup
        ariaLabel="Question 1"
        value={null}
        onValueChange={onChange}
        options={[
          { value: 'A', badge: 'A', label: 'First choice' },
          { value: 'B', badge: 'B', label: 'Second choice' },
        ]}
      />,
    )
    await user.click(screen.getByRole('radio', { name: /Second choice/i }))
    expect(onChange).toHaveBeenCalledWith('B')
  })

  it('renders ErrorState with request reference and retry button', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    render(<ErrorState kind="network" requestId="req-abc" onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Connection Interrupted')
    expect(screen.getByText(/req-abc/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Try again/i }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('opens and closes accessible Dialog', async () => {
    const user = userEvent.setup()
    render(
      <Dialog>
        <DialogTrigger asChild>
          <Button>Open Modal</Button>
        </DialogTrigger>
        <DialogContent title="Confirm Submission" description="This cannot be undone.">
          <p>Dialog body content</p>
        </DialogContent>
      </Dialog>,
    )
    await user.click(screen.getByRole('button', { name: 'Open Modal' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Confirm Submission')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close dialog' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('toggles password visibility via PasswordInput reveal button', async () => {
    const user = userEvent.setup()
    render(
      <FormField id="secret-field" label="Password">
        <PasswordInput id="secret-field" />
      </FormField>,
    )
    const input = screen.getByLabelText('Password') as HTMLInputElement
    expect(input.type).toBe('password')
    await user.click(screen.getByRole('button', { name: 'Reveal secret characters' }))
    expect(input.type).toBe('text')
    await user.click(screen.getByRole('button', { name: 'Hide secret characters' }))
    expect(input.type).toBe('password')
  })

  it('copies value via CopyButton and shows feedback', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    render(<CopyButton value="OES-REQ-99" label="Copy ID" />)
    await user.click(screen.getByRole('button', { name: /Copy ID/i }))
    expect(writeText).toHaveBeenCalledWith('OES-REQ-99')
    expect(await screen.findByText('Copied')).toBeInTheDocument()
  })

  it('switches Tabs panels and renders AnimatedNumber cleanly', async () => {
    const user = userEvent.setup()
    render(
      <div>
        <AnimatedNumber value={42} suffix="%" />
        <Tabs defaultValue="one">
          <TabsList>
            <TabsTrigger value="one">Tab One</TabsTrigger>
            <TabsTrigger value="two">Tab Two</TabsTrigger>
          </TabsList>
          <TabsContent value="one">First panel</TabsContent>
          <TabsContent value="two">Second panel</TabsContent>
        </Tabs>
      </div>,
    )
    expect(screen.getByText('First panel')).toBeVisible()
    await user.click(screen.getByRole('tab', { name: 'Tab Two' }))
    expect(screen.getByText('Second panel')).toBeVisible()
  })

  it('renders Avatar image URL and falls back to initials on error', () => {
    render(<Avatar name="Noorjahan Khatun" src="/api/v1/users/01USR/avatar?v=1" />)
    const img = screen.getByRole('img', { name: 'Noorjahan Khatun profile photo' })
    expect(img).toHaveAttribute('src', 'http://localhost:8000/api/v1/users/01USR/avatar?v=1')
    fireEvent.error(img)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('NK')).toBeInTheDocument()
  })
})
