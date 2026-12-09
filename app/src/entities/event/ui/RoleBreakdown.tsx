import type { RoleCount } from '@shared/api/events'

interface RoleBreakdownProps {
  breakdown: RoleCount[]
}

export function RoleBreakdown({ breakdown }: RoleBreakdownProps) {
  if (breakdown.length === 0) return null

  return (
    <div className="flex flex-wrap gap-1.5 px-3 py-2">
      {breakdown.map(({ role, attending }) => (
        <span
          key={role}
          className="rounded-full bg-green/10 px-2.5 py-1 text-caption font-medium text-green-ink"
        >
          {attending} {role}
        </span>
      ))}
    </div>
  )
}
