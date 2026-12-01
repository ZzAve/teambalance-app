import { createFileRoute } from '@tanstack/react-router'
import { TeamRequests } from '@features/manage-team-requests/ui/TeamRequests'
import { ManageCreationCodes } from '@features/manage-creation-codes/ui/ManageCreationCodes'

export const Route = createFileRoute('/admin/creation-codes')({
  component: CreationCodesAdminPage,
})

function CreationCodesAdminPage() {
  return (
    <div className="flex flex-col gap-10">
      <TeamRequests />
      <ManageCreationCodes />
    </div>
  )
}
