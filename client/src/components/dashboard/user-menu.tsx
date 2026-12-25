'use client'

import { ChevronsUpDown, LogOut, Settings, User } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { currentUser } from '@/lib/dashboard-data'
import { cn } from '@/lib/utils'

function UserAvatar({ size = 'default' }: { size?: 'sm' | 'default' }) {
  return (
    <Avatar size={size}>
      <AvatarFallback className="bg-primary text-[10px] font-medium text-primary-foreground">
        {currentUser.initials}
      </AvatarFallback>
    </Avatar>
  )
}

function UserMenuContent({ side, align }: { side: 'top' | 'bottom' | 'right'; align: 'start' | 'end' }) {
  return (
    <DropdownMenuContent side={side} align={align} className="w-56">
      <DropdownMenuGroup>
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="text-sm font-medium text-foreground">{currentUser.name}</span>
          <span className="text-xs font-normal text-muted-foreground">{currentUser.email}</span>
        </DropdownMenuLabel>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem>
          <User aria-hidden="true" />
          Profile
        </DropdownMenuItem>
        <DropdownMenuItem>
          <Settings aria-hidden="true" />
          Account settings
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive">
        <LogOut aria-hidden="true" />
        Log out
      </DropdownMenuItem>
    </DropdownMenuContent>
  )
}

export function SidebarUserMenu({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          'flex w-full items-center gap-2.5 rounded-md p-1.5 text-left transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-popup-open:bg-secondary',
          collapsed && 'justify-center',
        )}
      >
        <UserAvatar />
        {collapsed ? (
          <span className="sr-only">Open account menu for {currentUser.name}</span>
        ) : (
          <>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium text-foreground">{currentUser.name}</span>
              <span className="truncate text-xs text-muted-foreground">{currentUser.role}</span>
            </span>
            <ChevronsUpDown aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="sr-only">Open account menu</span>
          </>
        )}
      </DropdownMenuTrigger>
      <UserMenuContent side={collapsed ? 'right' : 'top'} align={collapsed ? 'end' : 'start'} />
    </DropdownMenu>
  )
}

export function HeaderUserMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex h-8 items-center gap-2 rounded-full px-1 transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:pr-2.5">
        <UserAvatar size="sm" />
        <span className="hidden text-sm font-medium text-foreground sm:inline">
          {currentUser.name.split(' ')[0]}
        </span>
        <span className="sr-only">Open account menu</span>
      </DropdownMenuTrigger>
      <UserMenuContent side="bottom" align="end" />
    </DropdownMenu>
  )
}