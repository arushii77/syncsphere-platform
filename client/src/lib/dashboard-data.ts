export type Priority = 'urgent' | 'high' | 'medium' | 'low'
export type TaskStatus = 'todo' | 'in-progress' | 'in-review' | 'done'
export type ProjectStatus = 'on-track' | 'at-risk' | 'ahead'

export type Member = {
  id: string
  name: string
  initials: string
  role: string
}

export const members: Record<string, Member> = {
  maya: { id: 'maya', name: 'Maya Chen', initials: 'MC', role: 'Product Lead' },
  daniel: { id: 'daniel', name: 'Daniel Okafor', initials: 'DO', role: 'Engineering Manager' },
  priya: { id: 'priya', name: 'Priya Raman', initials: 'PR', role: 'Product Designer' },
  lucas: { id: 'lucas', name: 'Lucas Moreau', initials: 'LM', role: 'Frontend Engineer' },
  sofia: { id: 'sofia', name: 'Sofia Lindqvist', initials: 'SL', role: 'Backend Engineer' },
  ethan: { id: 'ethan', name: 'Ethan Brooks', initials: 'EB', role: 'QA Engineer' },
  amara: { id: 'amara', name: 'Amara Nwosu', initials: 'AN', role: 'Data Analyst' },
}

export const currentUser = {
  ...members.maya,
  email: 'maya.chen@northwind.io',
}

export const workspaces = [
  { id: 'northwind', name: 'Northwind Labs', description: '7 members' },
  { id: 'atlas', name: 'Atlas Mobile', description: '4 members' },
  { id: 'personal', name: 'Personal', description: 'Only you' },
]

export type DocumentItem = {
  id: string
  title: string
  project: string
  updated: string
}

export const documents: DocumentItem[] = [
  { id: 'd1', title: 'Billing v2 technical spec', project: 'Billing Platform v2', updated: 'Edited 2h ago' },
  { id: 'd2', title: 'Ledger migration runbook', project: 'Billing Platform v2', updated: 'Edited yesterday' },
  { id: 'd3', title: 'Navigation research findings', project: 'Mobile App Redesign', updated: 'Edited Dec 21' },
  { id: 'd4', title: 'Onboarding funnel report — December', project: 'Q1 Customer Onboarding', updated: 'Edited 4h ago' },
  { id: 'd5', title: 'Q1 planning notes', project: 'Northwind Labs', updated: 'Edited Dec 18' },
]

export type Stat = {
  id: 'projects' | 'active' | 'completed' | 'overdue'
  label: string
  value: string
  description: string
  change: string
  trend: 'up' | 'down'
  sentiment: 'positive' | 'negative'
}

export const stats: Stat[] = [
  {
    id: 'projects',
    label: 'Total projects',
    value: '12',
    description: '3 kicked off this quarter',
    change: '+2',
    trend: 'up',
    sentiment: 'positive',
  },
  {
    id: 'active',
    label: 'Active tasks',
    value: '86',
    description: 'Across 7 teammates',
    change: '+8.4%',
    trend: 'up',
    sentiment: 'positive',
  },
  {
    id: 'completed',
    label: 'Completed tasks',
    value: '214',
    description: 'Last 30 days',
    change: '+12.1%',
    trend: 'up',
    sentiment: 'positive',
  },
  {
    id: 'overdue',
    label: 'Overdue tasks',
    value: '5',
    description: '2 fewer than last week',
    change: '−28%',
    trend: 'down',
    sentiment: 'positive',
  },
]

export type Project = {
  id: string
  name: string
  key: string
  description: string
  status: ProjectStatus
  progress: number
  tasksDone: number
  tasksTotal: number
  dueDate: string
  team: string[]
}

export const projects: Project[] = [
  {
    id: 'p1',
    name: 'Mobile App Redesign',
    key: 'MAR',
    description: 'iOS and Android navigation overhaul',
    status: 'on-track',
    progress: 68,
    tasksDone: 41,
    tasksTotal: 60,
    dueDate: 'Jan 30, 2027',
    team: ['priya', 'lucas', 'ethan', 'maya'],
  },
  {
    id: 'p2',
    name: 'Billing Platform v2',
    key: 'BIL',
    description: 'Usage-based pricing and invoicing',
    status: 'at-risk',
    progress: 42,
    tasksDone: 23,
    tasksTotal: 55,
    dueDate: 'Jan 15, 2027',
    team: ['sofia', 'daniel', 'amara'],
  },
  {
    id: 'p3',
    name: 'Q1 Customer Onboarding',
    key: 'ONB',
    description: 'Guided setup and in-app checklists',
    status: 'ahead',
    progress: 84,
    tasksDone: 32,
    tasksTotal: 38,
    dueDate: 'Feb 12, 2027',
    team: ['maya', 'priya', 'amara', 'lucas', 'ethan'],
  },
]

export type Task = {
  id: string
  key: string
  title: string
  project: string
  priority: Priority
  status: TaskStatus
  dueDate: string
  dueSoon?: boolean
  overdue?: boolean
  assignee: string
}

export const tasks: Task[] = [
  {
    id: 't1',
    key: 'BIL-142',
    title: 'Finalize proration logic for mid-cycle plan changes',
    project: 'Billing Platform v2',
    priority: 'urgent',
    status: 'in-progress',
    dueDate: 'Dec 26',
    dueSoon: true,
    assignee: 'maya',
  },
  {
    id: 't2',
    key: 'MAR-088',
    title: 'Review tab bar interaction prototype',
    project: 'Mobile App Redesign',
    priority: 'high',
    status: 'in-review',
    dueDate: 'Dec 27',
    dueSoon: true,
    assignee: 'priya',
  },
  {
    id: 't3',
    key: 'ONB-031',
    title: 'Write copy for workspace setup checklist',
    project: 'Q1 Customer Onboarding',
    priority: 'medium',
    status: 'todo',
    dueDate: 'Jan 3',
    assignee: 'maya',
  },
  {
    id: 't4',
    key: 'BIL-137',
    title: 'Migrate legacy invoices to new ledger schema',
    project: 'Billing Platform v2',
    priority: 'high',
    status: 'todo',
    dueDate: 'Dec 22',
    overdue: true,
    assignee: 'sofia',
  },
  {
    id: 't5',
    key: 'MAR-094',
    title: 'Audit accessibility of redesigned settings screens',
    project: 'Mobile App Redesign',
    priority: 'low',
    status: 'done',
    dueDate: 'Dec 20',
    assignee: 'ethan',
  },
]

export const productivity = [
  { day: 'Mon', completed: 18, created: 12 },
  { day: 'Tue', completed: 24, created: 19 },
  { day: 'Wed', completed: 21, created: 15 },
  { day: 'Thu', completed: 29, created: 22 },
  { day: 'Fri', completed: 26, created: 17 },
  { day: 'Sat', completed: 6, created: 3 },
  { day: 'Sun', completed: 4, created: 5 },
]

export type Activity = {
  id: string
  member: string
  action: string
  target: string
  context?: string
  time: string
}

export const activity: Activity[] = [
  {
    id: 'a1',
    member: 'priya',
    action: 'uploaded new designs to',
    target: 'MAR-088 Tab bar prototype',
    time: '12m ago',
  },
  {
    id: 'a2',
    member: 'daniel',
    action: 'moved',
    target: 'BIL-129 Tax calculation service',
    context: 'to In review',
    time: '48m ago',
  },
  {
    id: 'a3',
    member: 'sofia',
    action: 'commented on',
    target: 'BIL-137 Legacy invoice migration',
    time: '2h ago',
  },
  {
    id: 'a4',
    member: 'amara',
    action: 'shared',
    target: 'Onboarding funnel report — December',
    time: '4h ago',
  },
  {
    id: 'a5',
    member: 'lucas',
    action: 'completed',
    target: 'MAR-081 Gesture navigation spike',
    time: 'Yesterday',
  },
]

export type Deadline = {
  id: string
  title: string
  project: string
  date: string
  weekday: string
  relative: string
  priority: Priority
}

export const deadlines: Deadline[] = [
  {
    id: 'd1',
    title: 'Proration logic sign-off',
    project: 'Billing Platform v2',
    date: '26',
    weekday: 'Sat',
    relative: 'In 2 days',
    priority: 'urgent',
  },
  {
    id: 'd2',
    title: 'Tab bar prototype review',
    project: 'Mobile App Redesign',
    date: '27',
    weekday: 'Sun',
    relative: 'In 3 days',
    priority: 'high',
  },
  {
    id: 'd3',
    title: 'Checklist copy handoff',
    project: 'Q1 Customer Onboarding',
    date: '03',
    weekday: 'Sun',
    relative: 'Jan 3',
    priority: 'medium',
  },
  {
    id: 'd4',
    title: 'Billing beta go / no-go',
    project: 'Billing Platform v2',
    date: '15',
    weekday: 'Fri',
    relative: 'Jan 15',
    priority: 'high',
  },
]