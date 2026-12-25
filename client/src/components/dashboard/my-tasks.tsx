import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { members, tasks } from '@/lib/dashboard-data'
import { MemberAvatar, Panel, PriorityIndicator, StatusPill } from './shared'

export function MyTasks() {
  return (
    <Panel
      id="tasks-heading"
      title="My tasks"
      description="Assigned to you or your direct reports"
      action={
        <Button variant="outline" size="sm" className="bg-card">
          View board
        </Button>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-160 text-sm">
          <caption className="sr-only">Tasks with priority, status, due date and assignee</caption>
          <thead>
            <tr className="border-b text-left text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              <th scope="col" className="px-5 py-2.5 font-medium">Task</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Priority</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Status</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Due</th>
              <th scope="col" className="px-5 py-2.5 text-right font-medium">
                <span className="sr-only">Assignee</span>
                <span aria-hidden="true">Owner</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => (
              <tr key={task.id} className="border-b transition-colors last:border-b-0 hover:bg-background">
                <td className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    <span className="w-16 shrink-0 font-mono text-[11px] text-muted-foreground">{task.key}</span>
                    <div className="flex min-w-0 flex-col">
                      <span
                        className={cn(
                          'truncate font-medium text-foreground',
                          task.status === 'done' && 'text-muted-foreground line-through decoration-muted-foreground/50',
                        )}
                      >
                        {task.title}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">{task.project}</span>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-3">
                  <PriorityIndicator priority={task.priority} />
                </td>
                <td className="px-3 py-3">
                  <StatusPill status={task.status} />
                </td>
                <td className="px-3 py-3 whitespace-nowrap">
                  <span
                    className={cn(
                      'font-mono text-xs tabular-nums',
                      task.overdue ? 'font-medium text-destructive' : 'text-foreground/80',
                    )}
                  >
                    {task.dueDate}
                    {task.overdue ? <span className="ml-1.5 font-sans">· Overdue</span> : null}
                  </span>
                </td>
                <td className="px-5 py-3">
                  <div className="flex justify-end">
                    <MemberAvatar memberId={task.assignee} size="sm" />
                    <span className="sr-only">{members[task.assignee].name}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}