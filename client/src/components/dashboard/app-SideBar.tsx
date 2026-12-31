'use client'

import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import {
  CheckSquare,
  FileText,
  FolderKanban,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

type NavItem = {
  id: string
  label: string
  to: string
  icon: LucideIcon
  count?: number
  end?: boolean
}

const primaryNav: NavItem[] = [
  { id: 'overview', label: 'Overview', to: '/dashboard', icon: LayoutGrid, end: true },
  { id: 'projects', label: 'Projects', to: '/projects', icon: FolderKanban, count: 12 },
  { id: 'tasks', label: 'My Tasks', to: '/tasks', icon: CheckSquare, count: 9 },
  { id: 'team', label: 'Team', to: '/team', icon: Users },
  { id: 'assistant', label: 'AI Assistant', to: '/ai-assistant', icon: Sparkles },
  { id: 'documents', label: 'Documents', to: '/documents', icon: FileText },
]

const settingsItem: NavItem = { id: 'settings', label: 'Settings', to: '/settings', icon: Settings }

const favoriteProjects = [
  { id: 'MAR', name: 'Mobile App Redesign', color: 'bg-primary' },
  { id: 'BIL', name: 'Billing Platform v2', color: 'bg-warning' },
  { id: 'ONB', name: 'Q1 Customer Onboarding', color: 'bg-success' },
]

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground"
    >
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2">
        <circle cx="12" cy="12" r="7.5" />
        <path d="M4.5 12h15" strokeLinecap="round" />
      </svg>
    </span>
  )
}

export function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <BrandMark />
      <span className="text-[15px] font-semibold tracking-tight text-foreground">SyncSphere</span>
    </div>
  )
}

function WithTooltip({ label, enabled, children }: { label: string; enabled: boolean; children: React.ReactElement }) {
  if (!enabled) return children
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  )
}

export function SidebarNav({ onNavigate, collapsed = false }: { onNavigate?: () => void; collapsed?: boolean }) {
  const renderItem = (item: NavItem) => {
    const Icon = item.icon
    return (
      <li key={item.id}>
        <WithTooltip label={item.label} enabled={collapsed}>
          <NavLink
            to={item.to}
            end={item.end}
            aria-label={collapsed ? item.label : undefined}
            onClick={() => onNavigate?.()}
            className={({ isActive }) =>
              cn(
                'group relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                collapsed && 'justify-center px-0',
                isActive
                  ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                  : 'text-sidebar-foreground hover:bg-secondary hover:text-foreground',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive ? (
                  <span aria-hidden="true" className="absolute inset-y-1.5 -left-3 w-0.5 rounded-r-full bg-primary" />
                ) : null}
                <Icon
                  aria-hidden="true"
                  className={cn(
                    'size-4 shrink-0 transition-colors',
                    isActive ? 'text-sidebar-accent-foreground' : 'text-muted-foreground group-hover:text-foreground',
                  )}
                />
                {collapsed ? null : (
                  <>
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.count ? (
                      <span
                        className={cn(
                          'font-mono text-[11px] tabular-nums',
                          isActive ? 'text-sidebar-accent-foreground/80' : 'text-muted-foreground',
                        )}
                      >
                        {item.count}
                      </span>
                    ) : null}
                  </>
                )}
              </>
            )}
          </NavLink>
        </WithTooltip>
      </li>
    )
  }

  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4">
      <ul className="flex flex-col gap-0.5">{primaryNav.map(renderItem)}</ul>

      <div className="flex flex-col gap-1.5">
        {collapsed ? (
          <span aria-hidden="true" className="mx-2.5 h-px bg-border" />
        ) : (
          <p className="px-2.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Favorites</p>
        )}
        <ul aria-label="Favorite projects" className="flex flex-col gap-0.5">
          {favoriteProjects.map((project) => (
            <li key={project.id}>
              <WithTooltip label={project.name} enabled={collapsed}>
                <Link
                  to="/projects"
                  aria-label={collapsed ? project.name : undefined}
                  onClick={() => onNavigate?.()}
                  className={cn(
                    'flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm text-sidebar-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                    collapsed && 'justify-center px-0',
                  )}
                >
                  <span className="flex size-4 shrink-0 items-center justify-center">
                    <span aria-hidden="true" className={cn('size-2 rounded-sm', project.color)} />
                  </span>
                  {collapsed ? null : (
                    <>
                      <span className="flex-1 truncate">{project.name}</span>
                      <span className="font-mono text-[10px] text-muted-foreground">{project.id}</span>
                    </>
                  )}
                </Link>
              </WithTooltip>
            </li>
          ))}
        </ul>
      </div>

      <ul className="mt-auto flex flex-col gap-0.5">{renderItem(settingsItem)}</ul>
    </nav>
  )
}

export function AppSidebar() {
  const [collapsed, setCollapsed] = useState(false)
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose

  return (
    <TooltipProvider delay={150}>
      <aside
        data-collapsed={collapsed}
        className={cn(
          'sticky top-0 hidden h-svh shrink-0 flex-col border-r bg-sidebar transition-[width] duration-200 ease-out lg:flex',
          collapsed ? 'w-16' : 'w-60',
        )}
      >
        <div className={cn('flex h-14 items-center border-b', collapsed ? 'justify-center px-2' : 'justify-between px-5 pr-3')}>
          {collapsed ? <BrandMark /> : <Brand />}
          {collapsed ? null : (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <ToggleIcon aria-hidden="true" className="size-4" />
            </button>
          )}
        </div>
        <SidebarNav collapsed={collapsed} />
        {collapsed ? (
          <div className="flex justify-center px-3 pb-2">
            <WithTooltip label="Expand sidebar" enabled>
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
                className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <ToggleIcon aria-hidden="true" className="size-4" />
              </button>
            </WithTooltip>
          </div>
        ) : null}
      </aside>
    </TooltipProvider>
  )
}