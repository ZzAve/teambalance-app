import {afterEach, describe, expect, it} from 'vitest'
import {i18n} from '@shared/i18n/i18n'
import {STATE_CHIPS, TURNOUT_CHIPS} from './EventFiltersView'

describe('inactive chip classes never use bare text-gold', () => {
  const NOT_INK_SAFE = /\btext-gold(?!-)/

  it.each([...STATE_CHIPS, ...TURNOUT_CHIPS])('$inactive', ({inactive}) => {
    expect(inactive).not.toMatch(NOT_INK_SAFE)
  })
})

describe('chip labels follow the language', () => {
  afterEach(() => i18n.changeLanguage('en'))

  it('says the answer and turnout chips in Dutch', async () => {
    await i18n.changeLanguage('nl')
    expect(STATE_CHIPS.map((c) => c.label)).toEqual(['Aanwezig', 'Misschien', 'Afwezig', 'Geen reactie'])
    expect(TURNOUT_CHIPS.map((c) => c.label)).toEqual(['Positie onbezet', 'Plekken open', 'Compleet', 'Geen doel ingesteld'])
  })
})
