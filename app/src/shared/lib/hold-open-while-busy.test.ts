import { expect, it, vi } from 'vitest'
import { holdOpenWhileBusy } from './hold-open-while-busy'

it('drops a close while busy and passes every other change through', () => {
  const onOpenChange = vi.fn()

  holdOpenWhileBusy(true, onOpenChange)(false)
  expect(onOpenChange).not.toHaveBeenCalled()

  holdOpenWhileBusy(true, onOpenChange)(true)
  holdOpenWhileBusy(false, onOpenChange)(false)
  expect(onOpenChange.mock.calls).toEqual([[true], [false]])
})
