import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  useBulletinPosts,
  useCreateBulletinPost,
  useDeleteBulletinPost,
  useRestoreBulletinPost,
  useUpdateBulletinPost,
} from '@shared/api/bulletin'
import { useMembers } from '@shared/api/members'
import { useNow } from '@shared/lib/use-now'
import { BulletinBoardView } from './BulletinBoardView'

export function BulletinBoard({ isAdmin }: { isAdmin: boolean }) {
  const { t } = useTranslation()
  const { data: posts, isLoading, error, refetch } = useBulletinPosts()
  const { data: members } = useMembers()
  const createPost = useCreateBulletinPost()
  const updatePost = useUpdateBulletinPost()
  const deletePost = useDeleteBulletinPost()
  const restorePost = useRestoreBulletinPost()
  const now = useNow()

  const nameOf = (userId: string) =>
    members?.find((member) => member.userId === userId)?.displayName ?? t('bulletin.formerMember')

  return (
    <BulletinBoardView
      posts={(posts ?? []).map((post) => ({
        ...post,
        authorName: nameOf(post.authorId),
        edits: post.edits.map((edit) => ({ editorName: nameOf(edit.editorId), editedAt: edit.editedAt })),
      }))}
      isAdmin={isAdmin}
      isLoading={isLoading}
      isError={!!error}
      onRetry={() => void refetch()}
      onCreate={(content) => createPost.mutateAsync(content)}
      onUpdate={(id, content) => updatePost.mutateAsync({ id, ...content })}
      now={now}
      onDelete={(id) => deletePost.mutate(id, { onError: () => toast.error(t('bulletin.deleteFailed')) })}
      onRestore={(id) => restorePost.mutate(id, { onError: () => toast.error(t('bulletin.restoreFailed')) })}
    />
  )
}
