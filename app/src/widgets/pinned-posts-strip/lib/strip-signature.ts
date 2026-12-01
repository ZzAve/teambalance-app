interface PinnedPost {
  id: string
  postedAt: string
  edits: { editedAt: string }[]
}

export function stripSignature(pins: PinnedPost[]): string {
  return pins
    .map((post) => `${post.id}@${post.edits.at(-1)?.editedAt ?? post.postedAt}`)
    .sort()
    .join('|')
}
