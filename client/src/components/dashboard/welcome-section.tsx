import { FolderPlus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { currentUser } from '@/lib/dashboard-data'

export function WelcomeSection() {
  return (
    <section
      aria-labelledby="welcome-heading"
      className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
    >
      <div className="flex flex-col gap-1">
        <p className="font-mono text-xs text-muted-foreground">Thursday, December 24</p>
        <h1 id="welcome-heading" className="text-2xl font-semibold tracking-tight text-balance text-foreground">
          Good morning, {currentUser.name.split(' ')[0]}
        </h1>
        <p className="max-w-xl text-sm leading-relaxed text-pretty text-muted-foreground">
          You have 4 tasks due this week and one project that needs attention before the holiday freeze.
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button variant="outline" className="bg-card">
          <FolderPlus aria-hidden="true" />
          Create project
        </Button>
        <Button>
          <Plus aria-hidden="true" />
          Create task
        </Button>
      </div>
    </section>
  )
}