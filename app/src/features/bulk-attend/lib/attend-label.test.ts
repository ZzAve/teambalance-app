import { describe, expect, it, afterEach } from 'vitest'
import { i18n } from '@shared/i18n/i18n'
import { attendCount, attendLabel } from './attend-label'

describe('attendLabel', () => {
  it('names the type when the batch is all one kind', () => {
    expect(attendLabel(4, 'Training')).toBe('Mark me going for 4 trainings')
  })

  it('pluralizes an -ch ending correctly', () => {
    expect(attendLabel(3, 'Match')).toBe('Mark me going for 3 matches')
  })

  it('pluralizes a consonant + y ending correctly', () => {
    expect(attendLabel(2, 'Friendly')).toBe('Mark me going for 2 friendlies')
  })

  it('uses the singular noun for a single event', () => {
    expect(attendLabel(1, 'Training')).toBe('Mark me going for 1 training')
  })
})

describe('attendCount', () => {
  it('is the label without the lead, so the bar says the lead once', () => {
    expect(attendCount(3, 'Match')).toBe('3 matches')
    expect(attendCount(1, 'Training')).toBe('1 training')
  })
})

describe('attendLabel in Dutch', () => {
  afterEach(() => i18n.changeLanguage('en'))

  it('counts with the type name as the team wrote it, lowercased', async () => {
    await i18n.changeLanguage('nl')
    expect(attendLabel(1, 'Training')).toBe('Meld me aanwezig voor 1 training')
    expect(attendLabel(3, 'Wedstrijd')).toBe('Meld me aanwezig voor 3× wedstrijd')
    expect(attendCount(3, 'Wedstrijd')).toBe('3× wedstrijd')
  })
})
