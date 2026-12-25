'use client'

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { productivity } from '@/lib/dashboard-data'
import { Panel } from './shared'

const chartConfig = {
  completed: { label: 'Completed', color: 'var(--chart-1)' },
  created: { label: 'Created', color: 'var(--chart-2)' },
} satisfies ChartConfig

const totalCompleted = productivity.reduce((sum, d) => sum + d.completed, 0)
const totalCreated = productivity.reduce((sum, d) => sum + d.created, 0)

function Legend() {
  return (
    <ul className="flex items-center gap-4 text-xs text-muted-foreground">
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2 rounded-sm bg-chart-1" />
        Completed
        <span className="font-mono font-medium text-foreground tabular-nums">{totalCompleted}</span>
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2 rounded-sm bg-chart-2" />
        Created
        <span className="font-mono font-medium text-foreground tabular-nums">{totalCreated}</span>
      </li>
    </ul>
  )
}

export function ProductivityChart() {
  return (
    <Panel
      id="productivity-heading"
      title="Weekly productivity"
      description="Tasks completed vs. created · Dec 14 – 20"
      action={<Legend />}
    >
      <div className="px-3 pt-4 pb-2">
        <ChartContainer config={chartConfig} className="aspect-auto h-56 w-full">
          <BarChart
            data={productivity}
            barGap={3}
            margin={{ left: -16, right: 8, top: 4 }}
            accessibilityLayer
          >
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} />
            <YAxis tickLine={false} axisLine={false} tickMargin={4} width={40} />
            <ChartTooltip cursor={{ fill: 'var(--secondary)' }} content={<ChartTooltipContent />} />
            <Bar dataKey="completed" fill="var(--color-completed)" radius={[3, 3, 0, 0]} maxBarSize={18} />
            <Bar dataKey="created" fill="var(--color-created)" radius={[3, 3, 0, 0]} maxBarSize={18} />
          </BarChart>
        </ChartContainer>
      </div>
      <p className="border-t px-5 py-3 text-xs text-muted-foreground">
        Throughput peaked on <span className="font-medium text-foreground">Thursday</span>. The team closed{' '}
        <span className="font-medium text-foreground">{totalCompleted - totalCreated} more</span> tasks than it opened.
      </p>
    </Panel>
  )
}