'use client'

import { useState } from 'react'
import axios from 'axios'
import { Bell, Check, ChevronsUpDown, Menu, Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'

import { Brand, SidebarNav } from '../dashboard/app-SideBar'
import { GlobalSearch } from './global-search'
import { HeaderUserMenu } from './user-menu'
import api from '@/lib/api'

import {
  useWorkspace,
  type Workspace,
} from '@/context/workspaceContext'

function WorkspaceSelector() {
  const {
    workspaces,
    currentWorkspace,
    loading,
    switching,
    error,
    switchWorkspace,
    refreshWorkspaces,
  } = useWorkspace()

  // Create workspace states
  const [dialogOpen, setDialogOpen] = useState(false)
  const [workspaceName, setWorkspaceName] = useState('')
  const [description, setDescription] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')

  // Switch active workspace
  const handleWorkspaceSwitch = async (workspace: Workspace) => {
    if (workspace._id === currentWorkspace?._id || switching) {
      return
    }

    try {
      await switchWorkspace(workspace._id)
    } catch {
      // Error is already handled by WorkspaceContext.
    }
  }

  // Create new workspace
  const handleCreateWorkspace = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault()

    if (!workspaceName.trim()) {
      setCreateError('Workspace name is required.')
      return
    }

    if (!currentWorkspace?.organizationId?._id) {
      setCreateError('Select a workspace with a valid organization first.')
      return
    }

    try {
      setCreating(true)
      setCreateError('')

      // 1. Create workspace
      const response = await api.post('/workspaces', {
        name: workspaceName.trim(),
        description: description.trim(),
        organizationId: currentWorkspace.organizationId._id,
      })

      const newWorkspaceId = response.data.workspace._id

      // 2. Automatically select newly created workspace
      await switchWorkspace(newWorkspaceId)

      // 3. Refresh shared workspace list
      await refreshWorkspaces()

      // Reset form
      setWorkspaceName('')
      setDescription('')
      setDialogOpen(false)
    } catch (error) {
      console.error('Workspace creation failed:', error)

      if (axios.isAxiosError(error)) {
        setCreateError(
          error.response?.data?.message || 'Failed to create workspace.'
        )
      } else {
        setCreateError(
          error instanceof Error
            ? error.message
            : 'Something went wrong.'
        )
      }

      // Refresh in case workspace was created but selection failed.
      try {
        await refreshWorkspaces()
      } catch {
        // Keep the original error visible.
      }
    } finally {
      setCreating(false)
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              className="h-8 gap-2 px-2 text-sm font-medium text-foreground"
            />
          }
        >
          <span
            aria-hidden="true"
            className="flex size-5 items-center justify-center rounded bg-foreground font-mono text-[10px] font-semibold text-background"
          >
            {currentWorkspace?.name.charAt(0).toUpperCase() || 'S'}
          </span>

          <span className="max-w-32 truncate">
            {loading
              ? 'Loading...'
              : currentWorkspace?.name || 'Select workspace'}
          </span>

          <ChevronsUpDown
            aria-hidden="true"
            className="size-3.5 text-muted-foreground"
          />

          <span className="sr-only">Switch workspace</span>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Workspaces</DropdownMenuLabel>

            {loading && (
              <DropdownMenuItem disabled>
                Loading workspaces...
              </DropdownMenuItem>
            )}

            {!loading && workspaces.length === 0 && (
              <DropdownMenuItem disabled>
                No workspaces available
              </DropdownMenuItem>
            )}

            {!loading &&
              workspaces.map((workspace) => (
                <DropdownMenuItem
                  key={workspace._id}
                  disabled={switching}
                  onClick={() => handleWorkspaceSwitch(workspace)}
                >
                  <span
                    aria-hidden="true"
                    className="flex size-5 items-center justify-center rounded bg-secondary font-mono text-[10px] font-semibold text-secondary-foreground"
                  >
                    {workspace.name.charAt(0).toUpperCase()}
                  </span>

                  <span className="flex flex-1 flex-col">
                    <span>{workspace.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {workspace.organizationId?.name || workspace.description}
                    </span>
                  </span>

                  {workspace._id === currentWorkspace?._id && (
                    <Check
                      aria-hidden="true"
                      className="text-primary"
                    />
                  )}
                </DropdownMenuItem>
              ))}
          </DropdownMenuGroup>

          {error && (
            <p className="px-2 py-2 text-xs text-destructive">
              {error}
            </p>
          )}

          <div className="my-1 border-t" />

          <DropdownMenuItem
            onClick={() => {
              setCreateError('')
              setDialogOpen(true)
            }}
          >
            <Plus className="size-4" />
            Create new workspace
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Create Workspace Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create workspace</DialogTitle>

            <DialogDescription>
              Create a new workspace within your current organization.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateWorkspace} className="space-y-4">
            <div className="space-y-2">
              <label
                htmlFor="workspaceName"
                className="text-sm font-medium"
              >
                Workspace name
              </label>

              <input
                id="workspaceName"
                type="text"
                value={workspaceName}
                onChange={(event) => setWorkspaceName(event.target.value)}
                placeholder="e.g. Engineering"
                maxLength={100}
                required
                disabled={creating}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="workspaceDescription"
                className="text-sm font-medium"
              >
                Description
              </label>

              <textarea
                id="workspaceDescription"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What is this workspace for?"
                maxLength={500}
                rows={3}
                disabled={creating}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            {createError && (
              <p className="text-sm text-destructive">
                {createError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={creating}
              >
                Cancel
              </Button>

              <Button type="submit" disabled={creating}>
                {creating ? 'Creating...' : 'Create workspace'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}

function MobileNav() {
  const [open, setOpen] = useState(false)

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button variant="ghost" size="icon" className="lg:hidden" />
        }
      >
        <Menu aria-hidden="true" />
        <span className="sr-only">Open navigation</span>
      </SheetTrigger>

      <SheetContent side="left" className="w-72 gap-0 bg-sidebar p-0">
        <SheetTitle className="sr-only">Navigation</SheetTitle>

        <div className="flex h-14 items-center border-b px-5">
          <Brand />
        </div>

        <SidebarNav onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  )
}

export function TopHeader() {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur-sm sm:gap-3 md:px-6">
      <MobileNav />

      <WorkspaceSelector />

      <div className="mx-auto hidden w-full max-w-md flex-1 justify-center px-2 md:flex">
        <GlobalSearch />
      </div>

      <div className="ml-auto flex items-center gap-1">
        <div className="md:hidden">
          <GlobalSearch />
        </div>

        <Button variant="ghost" size="icon" className="relative">
          <Bell aria-hidden="true" />

          <span
            aria-hidden="true"
            className="absolute top-2 right-2 size-1.5 rounded-full bg-primary ring-2 ring-background"
          />

          <span className="sr-only">
            Notifications, 3 unread
          </span>
        </Button>

        <span
          aria-hidden="true"
          className="mx-1 h-5 w-px bg-border"
        />

        <HeaderUserMenu />
      </div>
    </header>
  )
}