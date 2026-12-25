import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom"

import Dashboard from "../pages/dashboard/dashboard"
import Projects from "../pages/projects/project"
import Tasks from "../pages/tasks/tasks"
import Team from "../pages/team/team"
import AIAssistant from "../pages/AI-Assistant/aiAssistant"
import Settings from "../pages/settings/settings"

function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>

        <Route path="/" element={<Navigate to="/dashboard" replace />} />

        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/tasks" element={<Tasks />} />
        <Route path="/team" element={<Team />} />
        <Route path="/ai-assistant" element={<AIAssistant />} />
        <Route path="/settings" element={<Settings />} />

      </Routes>
    </BrowserRouter>
  )
}

export default AppRoutes