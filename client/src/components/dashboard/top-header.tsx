'use client'

import { useState } from 'react'
import { Bell, Check, ChevronsUpDown, Menu } from 'lucide-react'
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
import { Brand, MobileSidebarFooter, SidebarNav } from '../dashboard/app-SideBar'
import { GlobalSearch } from './global-search'
import { HeaderUserMenu } from './user-menu'
import { workspaces } from '@/lib/dashboard-data'

function WorkspaceSelector() {
  const [workspaceId, setWorkspaceId] = useState(workspaces[0].id)
  const current = workspaces.find((w) => w.id === workspaceId) ?? workspaces[0]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" className="h-8 gap-2 px-2 text-sm font-medium text-foreground" />}
      >
        <span
          aria-hidden="true"
          className="flex size-5 items-center justify-center rounded bg-foreground font-mono text-[10px] font-semibold text-background"
        >
          {current.name.charAt(0)}
        </span>
        <span className="max-w-32 truncate">{current.name}</span>
        <ChevronsUpDown aria-hidden="true" className="size-3.5 text-muted-foreground" />
        <span className="sr-only">Switch workspace</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
          {workspaces.map((workspace) => (
            <DropdownMenuItem key={workspace.id} onClick={() => setWorkspaceId(workspace.id)}>
              <span
                aria-hidden="true"
                className="flex size-5 items-center justify-center rounded bg-secondary font-mono text-[10px] font-semibold text-secondary-foreground"
              >
                {workspace.name.charAt(0)}
              </span>
              <span className="flex flex-1 flex-col">
                <span>{workspace.name}</span>
                <span className="text-xs text-muted-foreground">{workspace.description}</span>
              </span>
              {workspace.id === workspaceId ? <Check aria-hidden="true" className="text-primary" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function MobileNav() {
  const [open, setOpen] = useState(false)
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" className="lg:hidden" />}>
        <Menu aria-hidden="true" />
        <span className="sr-only">Open navigation</span>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 gap-0 bg-sidebar p-0">
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <div className="flex h-14 items-center border-b px-5">
          <Brand />
        </div>
        <SidebarNav onNavigate={() => setOpen(false)} />
        <MobileSidebarFooter />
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
          <span aria-hidden="true" className="absolute top-2 right-2 size-1.5 rounded-full bg-primary ring-2 ring-background" />
          <span className="sr-only">Notifications, 3 unread</span>
        </Button>
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
        <HeaderUserMenu />
      </div>
    </header>
  )
}