import { AppSidebar } from '@/components/dashboard/app-SideBar'
import { TopHeader } from '@/components/dashboard/top-header'
import { WelcomeSection } from '@/components/dashboard/welcome-section'
import { StatsGrid } from '@/components/dashboard/stats-grid'
import { ProjectsOverview } from '@/components/dashboard/projects-overview'
import { MyTasks } from '@/components/dashboard/my-tasks'
import { ProductivityChart } from '@/components/dashboard/productivity-chart'
import { AiInsights, RecentActivity, UpcomingDeadlines } from '@/components/dashboard/side-panels'

export default function DashboardPage() {
  return (
    <div className="flex min-h-svh bg-background">
      <AppSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader />
        <main className="mx-auto flex w-full max-w-350 flex-col gap-6 px-4 py-6 md:px-6 lg:gap-8 lg:px-8 lg:py-8">
          <WelcomeSection />
          <StatsGrid />
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
            <div className="flex min-w-0 flex-col gap-6 lg:gap-8">
              <ProjectsOverview />
              <MyTasks />
              <ProductivityChart />
            </div>
            <aside aria-label="Insights and updates" className="flex flex-col gap-6">
              <AiInsights />
              <UpcomingDeadlines />
              <RecentActivity />
            </aside>
          </div>
        </main>
      </div>
    </div>
  )
}