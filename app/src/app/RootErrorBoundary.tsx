import { Component, type ReactNode } from 'react'
import { RouteErrorFallback } from '@shared/ui/RouteErrorFallback'

interface Props {
  children: ReactNode
  onError?: (error: unknown) => void
}

interface State {
  hasError: boolean
}

export class RootErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: unknown) {
    console.error('Uncaught render error surfaced to the root boundary:', error)
    this.props.onError?.(error)
  }

  render() {
    if (this.state.hasError) {
      return <RouteErrorFallback onRetry={() => window.location.reload()} />
    }
    return this.props.children
  }
}
