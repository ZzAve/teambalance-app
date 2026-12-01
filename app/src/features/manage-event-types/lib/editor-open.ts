export function isEditorOpen(args: {
  hasDraft: boolean
  submitted: boolean
  errorCode?: string | null
}): boolean {
  return args.hasDraft && (!args.submitted || !!args.errorCode)
}
