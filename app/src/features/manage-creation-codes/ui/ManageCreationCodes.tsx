import {
  CreationCodeError,
  useCreateCreationCode,
  useCreationCodes,
  useRevokeCreationCode,
} from '@shared/api/creation-codes'
import { ManageCreationCodesView } from './ManageCreationCodesView'

export function ManageCreationCodes() {
  const { data: codes, isLoading, error, refetch } = useCreationCodes()
  const createCode = useCreateCreationCode()
  const revokeCode = useRevokeCreationCode()

  const isForbidden = error instanceof CreationCodeError && error.code === 'FORBIDDEN'
  const isError = !!error && !isForbidden

  const activeError = [createCode.error, revokeCode.error].find(
    (e): e is CreationCodeError => e instanceof CreationCodeError,
  )
  const isSaving = createCode.isPending || revokeCode.isPending

  return (
    <ManageCreationCodesView
      codes={codes}
      isLoading={isLoading}
      isError={isError}
      onRetry={() => void refetch()}
      isForbidden={isForbidden}
      isSaving={isSaving}
      errorCode={activeError?.code ?? null}
      onCreate={() => createCode.mutate({})}
      onRevoke={(code) => revokeCode.mutate({ code: code.code })}
    />
  )
}
