import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { Button, ErrorState } from '@/components/ui'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error details intentionally withheld from end-user UI.
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
          <div className="max-w-md w-full">
            <ErrorState
              kind="unknown"
              title="An unexpected display error occurred"
              message="Please reload the page. Your saved progress on the server remains safe."
              action={
                <Button size="sm" onClick={() => window.location.reload()}>
                  Reload page
                </Button>
              }
            />
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
