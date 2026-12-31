import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Navbar } from './Navbar'
import { LogoutConfirmModal } from '@/components/auth/LogoutConfirmModal'

export function DashboardLayout() {
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [isMobileOpen, setIsMobileOpen] = useState(false)

  return (
    <div className="min-h-screen flex bg-[#FCFAF3] dark:bg-[#111111] text-[#171717] dark:text-[#F5F5F5] font-sans transition-colors duration-200 overflow-x-hidden">
      <Sidebar
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        isMobileOpen={isMobileOpen}
        setIsMobileOpen={setIsMobileOpen}
      />

      <div className="flex-1 flex flex-col min-w-0 bg-[#FCFAF3] dark:bg-[#111111]">
        <Navbar onMobileMenuClick={() => setIsMobileOpen(true)} />
        <main className="flex-1 p-4 md:p-6 lg:p-7 overflow-y-auto bg-[#FCFAF3] bg-[radial-gradient(ellipse_80%_40%_at_50%_-8%,rgba(245,196,81,0.09),transparent_72%)] dark:bg-[#111111] dark:bg-[radial-gradient(ellipse_75%_38%_at_50%_-5%,rgba(245,196,81,0.06),transparent_70%)]">
          <Outlet />
        </main>
      </div>
      <LogoutConfirmModal />
    </div>
  )
}
