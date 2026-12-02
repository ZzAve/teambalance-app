import { useMutation } from '@tanstack/react-query'
import { ApiError } from './api-error'
import { api } from './wirespec-client'
import { resetCacheForNewTenant } from './session-cache'
import type { TeamRef } from './generated/model/TeamRef'
import { i18n } from '@shared/i18n/i18n'

export type { Team } from './generated/model/Team'
export type { TeamRef } from './generated/model/TeamRef'

export type CreateTeamErrorCode =
  | 'INVALID_CREATION_CODE'
  | 'SLUG_TAKEN'
  | 'INVALID_SLUG'
  | 'INVALID_NAME'
  | 'GENERIC'

export class CreateTeamError extends Error {
  constructor(
    public readonly code: CreateTeamErrorCode,
    message: string,
    public readonly status?: number,
  ) {
    super(message)
    this.name = 'CreateTeamError'
  }
}

/** The error's message when its code is one of [codes], else null — how forms place a failure by field or banner. */
export function placeCreateTeamError(error: CreateTeamError | null | undefined, ...codes: CreateTeamErrorCode[]): string | null {
  return error && codes.includes(error.code) ? error.message : null
}

export function toCreateTeamError(status: number, code: string | undefined): CreateTeamError {
  if (status === 403) {
    return new CreateTeamError('INVALID_CREATION_CODE', i18n.t('errors.createTeam.invalidCode'), status)
  }
  if (status === 409) {
    return new CreateTeamError('SLUG_TAKEN', i18n.t('errors.createTeam.slugTaken'), status)
  }
  if (status === 400) {
    if (code === 'INVALID_NAME') return new CreateTeamError('INVALID_NAME', i18n.t('errors.createTeam.nameRequired'), status)
    if (code === 'INVALID_SLUG') {
      return new CreateTeamError('INVALID_SLUG', i18n.t('createTeam.slug.format'), status)
    }
  }
  return new CreateTeamError('GENERIC', i18n.t('errors.createTeam.generic'), status)
}

const statusOf = (error: unknown) => (error instanceof ApiError ? error.status : undefined)

export interface CreateTeamInput {
  name: string
  slug: string
  creationCode: string
}

export const createTeamMutationOptions = {
  onSuccess: resetCacheForNewTenant,
  mutationFn: async ({ name, slug, creationCode }: CreateTeamInput) => {
    // The page's language, for the team-created email when the founder has stored none (ADR-0043 §4).
    const language = i18n.language === 'nl' ? 'NL' : 'EN'
    const res = await api.createTeam({ body: { name, slug, creationCode, language } }).catch((error: unknown) => {
      throw new CreateTeamError('GENERIC', i18n.t('errors.createTeam.generic'), statusOf(error))
    })
    if (res.status === 201) return res.body
    const code = (res.body as { code?: string } | undefined)?.code
    throw toCreateTeamError(res.status, code)
  },
}

export function useCreateTeam() {
  return useMutation(createTeamMutationOptions)
}

export interface CreateMemberlessTeamInput {
  name: string
  slug: string
}

export function useCreateMemberlessTeam() {
  return useMutation({
    mutationFn: async ({ name, slug }: CreateMemberlessTeamInput) => {
      const res = await api.createMemberlessTeam({ body: { name, slug } }).catch((error: unknown) => {
        throw new CreateTeamError('GENERIC', i18n.t('errors.createTeam.genericMemberless'), statusOf(error))
      })
      if (res.status === 201) return res.body
      if (res.status === 403) {
        throw new CreateTeamError('GENERIC', i18n.t('errors.createTeam.noAccess'), res.status)
      }
      const code = (res.body as { code?: string } | undefined)?.code
      throw toCreateTeamError(res.status, code)
    },
  })
}

/**
 * The authorized switch (ADR-0023 §2). 'not-found' for an unknown slug *and* for one that is not the
 * caller's — the backend answers both with the same bare 404, and this preserves that. Any answer
 * other than 200, 401 or 404 throws, so a backend failure is never read as a refusal.
 */
export async function activateTeam(slug: string): Promise<TeamRef | 'not-found' | 'unauthenticated'> {
  const res = await api.activateTeam({ slug })
  if (res.status === 200) {
    await resetCacheForNewTenant()
    return res.body
  }
  if (res.status === 404) return 'not-found'
  if (res.status === 401) return 'unauthenticated'
  // A status outside the contract (a 5xx from the gateway) still arrives as a response.
  throw new Error(`Activating team ${slug} failed`)
}
