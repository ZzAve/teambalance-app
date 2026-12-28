import { isRedirect } from '@tanstack/react-router'
import { afterEach, expect, it } from 'vitest'
import { authMeQueryOptions } from '@shared/api/auth'
import { queryClient } from '@shared/api/query-client'
import { Route } from './add'

const enter = (role: 'ADMIN' | 'USER') => {
  queryClient.setQueryData(authMeQueryOptions.queryKey, { id: 'u1', role } as never)
  return (Route.options.beforeLoad as (ctx: unknown) => Promise<void>)({ params: { slug: 'setpoint-vt' } })
}

afterEach(() => queryClient.clear())

it('sends a Member who is not an Admin to the Team page', async () => {
  const error = await enter('USER').catch((e: unknown) => e)
  expect(isRedirect(error) && error.options.to).toBe('/t/setpoint-vt/team')
})

it('lets an Admin in', async () => {
  await expect(enter('ADMIN')).resolves.toBeUndefined()
})
