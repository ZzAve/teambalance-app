import { expect, it } from 'vitest'
import { hasOpenForms, holdOpenForm } from './open-forms'

it('counts a form as open until every hold is released, and a double release counts once', () => {
  expect(hasOpenForms()).toBe(false)
  const first = holdOpenForm()
  const second = holdOpenForm()
  first()
  first()
  expect(hasOpenForms()).toBe(true)
  second()
  expect(hasOpenForms()).toBe(false)
})
