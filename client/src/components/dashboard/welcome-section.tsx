import { FolderPlus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/context/AuthContext'
import { useWorkspace } from '@/context/workspaceContext'

export function WelcomeSection() {
  const { user } = useAuth()
  const { currentWorkspace } = useWorkspace()

  const firstName = user?.name?.split(' ')[0] || 'there'

  return (
    <section
      aria-labelledby="welcome-heading"
      className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
    >
      <div className="flex flex-col gap-1">
        <p className="font-mono text-xs text-muted-foreground">
          {currentWorkspace?.name || 'Your workspace'}
        </p>

        <h1
          id="welcome-heading"
          className="text-2xl font-semibold tracking-tight text-balance text-foreground"
        >
          Welcome back, {firstName}!
        </h1>

        <p className="max-w-xl text-sm leading-relaxed text-pretty text-muted-foreground">
          Here's what's happening in your workspace today.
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