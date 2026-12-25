import { ArrowRight, Sparkles, TrendingDown, UsersRound } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { activity, deadlines, members } from '@/lib/dashboard-data'
import { MemberAvatar, Panel, PriorityIndicator } from './shared'

export function AiInsights() {
  return (
    <section
      aria-labelledby="ai-insights-heading"
      className="flex flex-col rounded-lg border border-primary/20 bg-card shadow-xs"
    >
      <header className="flex items-center justify-between gap-3 px-5 pt-4">
        <h2 id="ai-insights-heading" className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span
            aria-hidden="true"
            className="flex size-6 items-center justify-center rounded-md bg-accent text-accent-foreground"
          >
            <Sparkles className="size-3.5" />
          </span>
          AI insights
        </h2>
        <span className="font-mono text-[11px] text-muted-foreground">Updated 9:02 AM</span>
      </header>

      <dl className="flex flex-col gap-4 px-5 py-4">
        <div className="flex gap-3">
          <TrendingDown aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-muted-foreground">Delay risk</dt>
            <dd className="text-sm leading-relaxed text-foreground">
              <span className="font-medium">Billing Platform v2</span> is trending{' '}
              <span className="font-medium">6 days</span> behind its Jan 15 target. Velocity dropped 31% since the
              ledger migration was blocked.
            </dd>
          </div>
        </div>
        <div className="flex gap-3">
          <UsersRound aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-muted-foreground">Workload</dt>
            <dd className="text-sm leading-relaxed text-foreground">
              Sofia owns 14 open tasks, about 2× the team average. Lucas has capacity after wrapping the gesture spike.
            </dd>
          </div>
        </div>
      </dl>

      <div className="mx-5 mb-5 flex flex-col gap-3 rounded-md bg-accent p-3">
        <p className="text-xs font-medium text-accent-foreground">Suggested action</p>
        <p className="text-sm leading-relaxed text-foreground">
          Reassign <span className="font-mono text-xs">BIL-137</span> and two related tickets from Sofia to Lucas to
          recover roughly 4 days.
        </p>
        <div className="flex items-center gap-2">
          <Button size="sm">Review reassignment</Button>
          <Button size="sm" variant="ghost" className="text-muted-foreground">
            Dismiss
          </Button>
        </div>
      </div>
    </section>
  )
}

export function UpcomingDeadlines() {
  return (
    <Panel
      id="deadlines-heading"
      title="Upcoming deadlines"
      action={
        <Button variant="ghost" size="icon-sm" className="text-muted-foreground">
          <ArrowRight aria-hidden="true" />
          <span className="sr-only">Open calendar</span>
        </Button>
      }
    >
      <ol className="flex flex-col">
        {deadlines.map((deadline, index) => (
          <li key={deadline.id} className="flex items-center gap-3 border-b px-5 py-3 last:border-b-0">
            <div
              className={cn(
                'flex w-10 shrink-0 flex-col items-center rounded-md border py-1',
                index === 0 ? 'border-destructive/30 bg-destructive/5' : 'bg-background',
              )}
            >
              <span className="text-[10px] font-medium uppercase text-muted-foreground">{deadline.weekday}</span>
              <span
                className={cn(
                  'font-mono text-sm font-semibold tabular-nums',
                  index === 0 ? 'text-destructive' : 'text-foreground',
                )}
              >
                {deadline.date}
              </span>
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="truncate text-sm font-medium text-foreground">{deadline.title}</p>
              <p className="truncate text-xs text-muted-foreground">{deadline.project}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <PriorityIndicator priority={deadline.priority} showLabel={false} />
              <span className="text-[11px] text-muted-foreground">{deadline.relative}</span>
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  )
}

export function RecentActivity() {
  return (
    <Panel id="activity-heading" title="Recent activity">
      <ol className="flex flex-col gap-4 px-5 py-4">
        {activity.map((item) => (
          <li key={item.id} className="flex gap-3">
            <MemberAvatar memberId={item.member} size="sm" className="mt-0.5" />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="text-sm leading-relaxed text-pretty text-foreground/80">
                <span className="font-medium text-foreground">{members[item.member].name}</span> {item.action}{' '}
                <span className="font-medium text-foreground">{item.target}</span>
                {item.context ? ` ${item.context}` : null}
              </p>
              <time className="text-xs text-muted-foreground">{item.time}</time>
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  )
}
