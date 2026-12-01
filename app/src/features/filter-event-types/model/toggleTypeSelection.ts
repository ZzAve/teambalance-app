export function toggleTypeSelection<T extends string>(
    active: Set<T>,
    allIds: readonly T[],
    tappedId: T,
): Set<T> {
    if (active.size === allIds.length) {
        return new Set([tappedId])
    }
    const next = new Set(active)
    if (next.has(tappedId)) {
        next.delete(tappedId)
        if (next.size === 0) {
            return new Set(allIds)
        }
    } else {
        next.add(tappedId)
    }
    return next
}
