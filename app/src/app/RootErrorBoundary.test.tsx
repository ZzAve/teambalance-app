import { render, screen } from '@testing-library/react'
import { RootErrorBoundary } from './RootErrorBoundary'

function Thrower({ value }: { value: unknown }): never {
  throw value
}

describe('RootErrorBoundary', () => {
  it('renders the children when nothing throws', () => {
    render(
      <RootErrorBoundary>
        <p>all good</p>
      </RootErrorBoundary>,
    )
    expect(screen.getByText('all good')).toBeInTheDocument()
  })

  it('catches a thrown `undefined` and shows the themed retry fallback (not a blank frame)', () => {
    // React logs the caught error; silence the expected noise so the run stays readable.
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <RootErrorBoundary>
        <Thrower value={undefined} />
      </RootErrorBoundary>,
    )
    expect(screen.getByText(/couldn't load this page/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument()
    spy.mockRestore()
  })

  it('also catches a thrown Error', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <RootErrorBoundary>
        <Thrower value={new Error('boom')} />
      </RootErrorBoundary>,
    )
    expect(screen.getByText(/couldn't load this page/i)).toBeInTheDocument()
    spy.mockRestore()
  })

  it('reports the caught error through onError, so it reaches error tracking', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const onError = vi.fn()
    const error = new Error('boom')
    render(
      <RootErrorBoundary onError={onError}>
        <Thrower value={error} />
      </RootErrorBoundary>,
    )
    expect(onError).toHaveBeenCalledWith(error)
    spy.mockRestore()
  })
})
