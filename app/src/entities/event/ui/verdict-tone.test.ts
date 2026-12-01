import {describe, expect, it} from 'vitest'
import {VERDICT_TONE} from './verdict-tone'

describe('verdict tone classes never use gold-dark as bare ink', () => {
  const NOT_INK_SAFE = /\btext-gold(?!-ink\b)/

  it.each(Object.entries(VERDICT_TONE))('%s: %s', (_tone, className) => {
    expect(className).not.toMatch(NOT_INK_SAFE)
  })
})
