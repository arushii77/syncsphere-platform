import { AlertCircle, ArrowDownRight, ArrowUpRight, CircleCheck, FolderKanban, ListTodo } from 'lucide-react'
import { cn } from '@/lib/utils'
import { stats, type Stat } from '@/lib/dashboard-data'

const icons = {
  projects: FolderKanban,
  active: ListTodo,
  completed: CircleCheck,
  overdue: AlertCircle,
} as const

function StatCard({ stat }: { stat: Stat }) {
  const Icon = icons[stat.id]
  const TrendIcon = stat.trend === 'up' ? ArrowUpRight : ArrowDownRight
  return (
    <li className="flex flex-col gap-3 rounded-lg border bg-card p-4 shadow-xs">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
        <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
      </div>
      <div className="flex items-baseline gap-2">
        <p className="font-mono text-2xl font-semibold tracking-tight text-foreground tabular-nums">{stat.value}</p>
        <span
          className={cn(
            'inline-flex items-center gap-0.5 text-xs font-medium tabular-nums',
            stat.sentiment === 'positive' ? 'text-success' : 'text-destructive',
          )}
        >
          <TrendIcon aria-hidden="true" className="size-3.5" />
          {stat.change}
          <span className="sr-only">{stat.trend === 'up' ? 'increase' : 'decrease'} versus last period</span>
        </span>
      </div>
      <p className="text-xs text-muted-foreground">{stat.description}</p>
    </li>
  )
}

export function StatsGrid() {
  return (
    <section aria-label="Key metrics">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {stats.map((stat) => (
          <StatCard key={stat.id} stat={stat} />
        ))}
      </ul>
    </section>
  )
}