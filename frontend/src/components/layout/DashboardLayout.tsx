import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Navbar } from './Navbar'
import { LogoutConfirmModal } from '@/components/auth/LogoutConfirmModal'

export function DashboardLayout() {
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [isMobileOpen, setIsMobileOpen] = useState(false)

  return (
    <div className="min-h-screen flex bg-[#F3F6FA] dark:bg-[#000000] text-[#0F172A] dark:text-[#F8FAFC] font-sans transition-colors duration-200">
      {/* Animated Collapsible Sidebar */}
      <Sidebar
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        isMobileOpen={isMobileOpen}
        setIsMobileOpen={setIsMobileOpen}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#F3F6FA] dark:bg-[#000000]">
        <Navbar onMobileMenuClick={() => setIsMobileOpen(true)} />
        <main className="flex-1 p-4 md:p-6 overflow-y-auto bg-[#F3F6FA] dark:bg-[#000000]">
          <Outlet />
        </main>
      </div>
      <LogoutConfirmModal />
    </div>
  )
}
