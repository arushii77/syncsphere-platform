import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Avatar, AvatarFallback, AvatarGroup } from '@/components/ui/avatar'
import { members, type Priority, type TaskStatus } from '@/lib/dashboard-data'

export function Panel({
  title,
  description,
  action,
  children,
  className,
  id,
}: {
  title: string
  description?: string
  action?: ReactNode
  children: ReactNode
  className?: string
  id: string
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn('flex flex-col rounded-lg border bg-card shadow-xs', className)}
    >
      <header className="flex items-start justify-between gap-4 border-b px-5 py-4">
        <div className="flex flex-col gap-0.5">
          <h2 id={id} className="text-sm font-semibold text-foreground">
            {title}
          </h2>
          {description ? (
            <p className="text-xs text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

export function MemberAvatar({
  memberId,
  size = 'default',
  className,
}: {
  memberId: string
  size?: 'default' | 'sm' | 'lg'
  className?: string
}) {
  const member = members[memberId]
  return (
    <Avatar size={size} className={className}>
      <AvatarFallback
        title={member.name}
        className={cn(
          'bg-secondary font-medium text-secondary-foreground',
          size === 'sm' ? 'text-[10px]' : 'text-[11px]',
        )}
      >
        {member.initials}
      </AvatarFallback>
    </Avatar>
  )
}

export function MemberStack({ ids, max = 4 }: { ids: string[]; max?: number }) {
  const visible = ids.slice(0, max)
  const remaining = ids.length - visible.length
  const names = ids.map((id) => members[id].name).join(', ')
  return (
    <div className="flex items-center" aria-label={`Team: ${names}`} role="img">
      <AvatarGroup>
        {visible.map((id) => (
          <MemberAvatar key={id} memberId={id} className="ring-2 ring-card" />
        ))}
      </AvatarGroup>
      {remaining > 0 ? (
        <span className="ml-1.5 text-xs text-muted-foreground">+{remaining}</span>
      ) : null}
    </div>
  )
}

const priorityMeta: Record<Priority, { label: string; bars: number; tone: string }> = {
  urgent: { label: 'Urgent', bars: 3, tone: 'text-destructive' },
  high: { label: 'High', bars: 3, tone: 'text-warning' },
  medium: { label: 'Medium', bars: 2, tone: 'text-foreground/70' },
  low: { label: 'Low', bars: 1, tone: 'text-muted-foreground' },
}

export function PriorityIndicator({
  priority,
  showLabel = true,
}: {
  priority: Priority
  showLabel?: boolean
}) {
  const meta = priorityMeta[priority]
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium', meta.tone)}>
      <span aria-hidden="true" className="flex h-3 items-end gap-0.5">
        {[1, 2, 3].map((level) => (
          <span
            key={level}
            className={cn(
              'w-0.5 rounded-full bg-current',
              level === 1 && 'h-1.5',
              level === 2 && 'h-2.25',
              level === 3 && 'h-3',
              level > meta.bars && 'opacity-20',
            )}
          />
        ))}
      </span>
      <span className={cn(!showLabel && 'sr-only')}>{meta.label}</span>
    </span>
  )
}

const statusMeta: Record<TaskStatus, { label: string; dot: string }> = {
  todo: { label: 'To do', dot: 'border border-muted-foreground/60 bg-transparent' },
  'in-progress': { label: 'In progress', dot: 'bg-primary' },
  'in-review': { label: 'In review', dot: 'bg-warning' },
  done: { label: 'Done', dot: 'bg-success' },
}

export function StatusPill({ status }: { status: TaskStatus }) {
  const meta = statusMeta[status]
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border bg-background px-2 py-0.5 text-xs text-foreground/80">
      <span aria-hidden="true" className={cn('size-1.5 rounded-full', meta.dot)} />
      {meta.label}
    </span>
  )
}