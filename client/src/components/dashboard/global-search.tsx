'use client'

import { useEffect, useState } from 'react'
import { CheckSquare, FileText, FolderKanban, Search } from 'lucide-react'
import {
  CommandDialog,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command'
import { Button } from '@/components/ui/button'
import { documents, members, projects, tasks } from '@/lib/dashboard-data'

const statusLabel = {
  'on-track': 'On track',
  'at-risk': 'At risk',
  ahead: 'Ahead',
} as const

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="pointer-events-none rounded border bg-secondary px-1.5 font-mono text-[10px] leading-4 text-muted-foreground">
      {children}
    </kbd>
  )
}

export function GlobalSearch() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        setOpen((value) => !value)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const select = () => setOpen(false)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-keyshortcuts="Meta+K Control+K"
        className="hidden h-8 w-full items-center gap-2 rounded-md border bg-card px-2.5 text-sm text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:flex"
      >
        <Search aria-hidden="true" className="size-4" />
        <span className="flex-1 truncate text-left">Search projects, tasks, people, docs…</span>
        <Kbd>⌘K</Kbd>
      </button>
      <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setOpen(true)}>
        <Search aria-hidden="true" />
        <span className="sr-only">Search</span>
      </Button>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Search SyncSphere"
        description="Search projects, tasks, team members, and documents"
        className="sm:max-w-xl"
      >
        <Command>
          <CommandInput placeholder="Search projects, tasks, people, docs…" />
          <CommandList className="max-h-[min(420px,60svh)]">
            <CommandEmpty>No results found.</CommandEmpty>

            <CommandGroup heading="Projects">
              {projects.map((project) => (
                <CommandItem
                  key={project.id}
                  value={`${project.name} ${project.key} ${project.description}`}
                  onSelect={select}
                >
                  <FolderKanban aria-hidden="true" />
                  <span className="flex-1 truncate">{project.name}</span>
                  <CommandShortcut>{statusLabel[project.status]}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandSeparator />

            <CommandGroup heading="Tasks">
              {tasks.map((task) => (
                <CommandItem key={task.id} value={`${task.key} ${task.title} ${task.project}`} onSelect={select}>
                  <CheckSquare aria-hidden="true" />
                  <span className="w-16 shrink-0 font-mono text-[11px] text-muted-foreground">{task.key}</span>
                  <span className="flex-1 truncate">{task.title}</span>
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandSeparator />

            <CommandGroup heading="Team members">
              {Object.values(members).map((member) => (
                <CommandItem key={member.id} value={`${member.name} ${member.role}`} onSelect={select}>
                  <span
                    aria-hidden="true"
                    className="flex size-5 shrink-0 items-center justify-center rounded-full bg-secondary text-[9px] font-medium text-secondary-foreground"
                  >
                    {member.initials}
                  </span>
                  <span className="flex-1 truncate">{member.name}</span>
                  <CommandShortcut>{member.role}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandSeparator />

            <CommandGroup heading="Documents">
              {documents.map((doc) => (
                <CommandItem key={doc.id} value={`${doc.title} ${doc.project}`} onSelect={select}>
                  <FileText aria-hidden="true" />
                  <span className="flex-1 truncate">{doc.title}</span>
                  <CommandShortcut>{doc.updated}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          <div className="flex items-center gap-4 border-t px-3 py-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Kbd>↑↓</Kbd> Navigate
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>↵</Kbd> Open
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>Esc</Kbd> Close
            </span>
          </div>
        </Command>
      </CommandDialog>
    </>
  )
}