import { expect, it } from 'vitest'
import { inviteState } from './invite-state'

const CLAIM = { teamName: 'Heren 3', memberId: 'sanne', displayName: 'Sanne de Vries', shirtNumber: 7, position: 'Setter' }
const base = { isLoadingSession: false, refusal: null, signedIn: true, sent: false, accepting: false, isPreviewError: false }

it('asks a signed-in Account to confirm a claim link, and joins a team link straight away', () => {
  expect(inviteState({ ...base, preview: CLAIM })).toBe('confirm')
  expect(inviteState({ ...base, preview: CLAIM, accepting: true })).toBe('joining')
  expect(inviteState({ ...base, preview: null })).toBe('joining')
  // Back in the tab that asked for the magic link: the invite is applied already.
  expect(inviteState({ ...base, preview: CLAIM, sent: true })).toBe('joining')
})

it('does not guess what kind of link it is while the preview is unknown', () => {
  expect(inviteState({ ...base, preview: undefined })).toBe('loading')
  expect(inviteState({ ...base, preview: undefined, isPreviewError: true })).toBe('loadError')
  expect(inviteState({ ...base, preview: 'throttled' })).toBe('loadError')
})

it('shows the plain form to a signed-out visitor whose preview was throttled', () => {
  const visitor = { ...base, signedIn: false }
  expect(inviteState({ ...visitor, preview: 'throttled' })).toBe('form')
  expect(inviteState({ ...visitor, preview: CLAIM })).toBe('form')
  expect(inviteState({ ...visitor, preview: CLAIM, sent: true })).toBe('sent')
  expect(inviteState({ ...visitor, preview: undefined })).toBe('loading')
  expect(inviteState({ ...visitor, preview: undefined, isPreviewError: true })).toBe('loadError')
  expect(inviteState({ ...visitor, preview: CLAIM, refusal: 'invalid' })).toBe('invalid')
  expect(inviteState({ ...visitor, preview: CLAIM, isLoadingSession: true })).toBe('loading')
})
