import { ArrowRight, CalendarDays } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { projects, type Project, type ProjectStatus } from '@/lib/dashboard-data'
import { MemberStack } from './shared'

const statusMeta: Record<ProjectStatus, { label: string; className: string; bar: string }> = {
  'on-track': { label: 'On track', className: 'bg-accent text-accent-foreground', bar: 'bg-primary' },
  'at-risk': { label: 'At risk', className: 'bg-warning/12 text-warning', bar: 'bg-warning' },
  ahead: { label: 'Ahead', className: 'bg-success/10 text-success', bar: 'bg-success' },
}

function ProjectCard({ project }: { project: Project }) {
  const status = statusMeta[project.status]
  return (
    <li>
      <article
        id={`project-${project.key}`}
        className="flex h-full flex-col gap-4 rounded-lg border bg-card p-4 shadow-xs transition-colors hover:border-foreground/20"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="font-mono text-[11px] text-muted-foreground">{project.key}</span>
            <h3 className="truncate text-sm font-semibold text-foreground">
              <a href={`#project-${project.key}`} className="hover:underline focus-visible:underline">
                {project.name}
              </a>
            </h3>
            <p className="truncate text-xs text-muted-foreground">{project.description}</p>
          </div>
          <span className={cn('shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium', status.className)}>
            {status.label}
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              {project.tasksDone} of {project.tasksTotal} tasks
            </span>
            <span className="font-mono font-medium text-foreground tabular-nums">{project.progress}%</span>
          </div>
          <div
            role="progressbar"
            aria-label={`${project.name} completion`}
            aria-valuenow={project.progress}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-1.5 overflow-hidden rounded-full bg-secondary"
          >
            <div className={cn('h-full rounded-full', status.bar)} style={{ width: `${project.progress}%` }} />
          </div>
        </div>

        <div className="mt-auto flex items-center justify-between border-t pt-3">
          <MemberStack ids={project.team} max={3} />
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarDays aria-hidden="true" className="size-3.5" />
            <span className="sr-only">Due</span>
            {project.dueDate}
          </span>
        </div>
      </article>
    </li>
  )
}

export function ProjectsOverview() {
  return (
    <section aria-labelledby="projects-heading" className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 id="projects-heading" className="text-sm font-semibold text-foreground">
          Active projects
        </h2>
        <Button variant="ghost" size="sm" className="text-muted-foreground">
          View all
          <ArrowRight aria-hidden="true" />
        </Button>
      </div>
      <ul className="grid gap-3 md:grid-cols-3 lg:gap-4">
        {projects.map((project) => (
          <ProjectCard key={project.id} project={project} />
        ))}
      </ul>
    </section>
  )
}