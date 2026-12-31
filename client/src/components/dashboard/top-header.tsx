'use client'

import { useState } from 'react'
import { Bell, Building2, Check, ChevronsUpDown, Menu, Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'

import { Brand, SidebarNav } from '../dashboard/app-SideBar'
import { GlobalSearch } from './global-search'
import { HeaderUserMenu } from './user-menu'

import {
  useWorkspace,
  type Workspace,
} from '@/context/workspaceContext'
import { useOrganization } from '@/context/OrganizationContext'
import { CreateOrganizationDialog } from '@/components/organization/CreateOrganizationDialog'
import { CreateWorkspaceDialog } from '@/components/workspace/CreateWorkspaceDialog'

function WorkspaceSelector() {
  const {
    workspaces,
    currentWorkspace,
    loading,
    switching,
    error,
    switchWorkspace,
  } = useWorkspace()
  const {
    organizations,
    loading: organizationsLoading,
  } = useOrganization()

  // Create organization dialog state
  const [orgDialogOpen, setOrgDialogOpen] = useState(false)
  const [orgNotice, setOrgNotice] = useState('')

  // Create workspace dialog state
  const [dialogOpen, setDialogOpen] = useState(false)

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
            {loading || organizationsLoading
              ? 'Loading...'
              : currentWorkspace?.name ||
                (organizations.length === 0
                  ? 'Get started'
                  : 'Select workspace')}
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

          {orgNotice && (
            <p className="px-2 py-2 text-xs text-amber-600 dark:text-amber-400">
              {orgNotice}
            </p>
          )}

          <div className="my-1 border-t" />

          <DropdownMenuItem
            onClick={() => {
              setOrgNotice('')
              setOrgDialogOpen(true)
            }}
          >
            <Building2 className="size-4" />
            Create Organization
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => {
              setOrgNotice('')
              setDialogOpen(true)
            }}
          >
            <Plus className="size-4" />
            Create new workspace
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <CreateOrganizationDialog
        open={orgDialogOpen}
        onOpenChange={setOrgDialogOpen}
        onCreated={(result) => {
          setOrgNotice(result.warning || '')
        }}
      />

      <CreateWorkspaceDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onCreated={(result) => {
          setOrgNotice(result.warning || '')
        }}
      />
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