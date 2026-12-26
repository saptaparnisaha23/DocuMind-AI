import { useLocation } from 'react-router-dom'
import { Search, Menu, Bell, Sun, Moon, LogOut } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/avatar'
import { useTheme } from '@/components/providers/ThemeProvider'
import { useAuth } from '@/context/AuthContext'
import { BackendStatusIndicator } from './BackendStatusIndicator'

interface NavbarProps {
  onMobileMenuClick: () => void
}

const routeTitles: Record<string, string> = {
  '/': 'Dashboard',
  '/chat': 'AI Chat Workspace',
  '/documents': 'Knowledge Library',
  '/compare': 'Analyze & Compare',
  '/collections': 'Workspaces',
  '/history': 'Activity',
  '/settings': 'Settings',
}

export function Navbar({ onMobileMenuClick }: NavbarProps) {
  const location = useLocation()
  const { theme, setTheme } = useTheme()
  const { user, requestLogout } = useAuth()
  const currentTitle = routeTitles[location.pathname] || 'Workspace'
  const initials = (user?.name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <header className="h-14 px-4 md:px-6 flex items-center justify-between gap-4 sticky top-0 z-20 bg-[#090909]/95 backdrop-blur-md border-b border-[#262626] text-white select-none">
      {/* Left Section: Mobile Menu & Clean Title + Status */}
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={onMobileMenuClick}
          className="md:hidden text-[#A1A1AA] hover:text-white h-8 w-8"
        >
          <Menu className="w-4 h-4" />
        </Button>

        <div className="flex items-center gap-3">
          <h1 className="font-bold text-base sm:text-lg text-white tracking-tight leading-snug">{currentTitle}</h1>
          <BackendStatusIndicator />
        </div>

      </div>

      {/* Right Section: Global Search Bar & User Actions */}
      <div className="flex items-center gap-2.5">
        {/* Global Search Bar (Matching Mockup: Search documents, chats, or topics... ⌘K) */}
        <div className="relative w-44 sm:w-64 md:w-80">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#71717A] pointer-events-none" />
          <Input
            placeholder="Search documents, chats, or topics..."
            className="pl-9 pr-10 bg-[#141414] border-[#262626] text-xs h-8 rounded-xl text-white placeholder:text-[#71717A] focus-visible:ring-white/20"
          />
          <kbd className="hidden md:inline-flex absolute right-2.5 top-1/2 -translate-y-1/2 items-center gap-0.5 rounded-md border border-[#262626] bg-[#1E1E1E] px-1.5 py-0.5 text-[10px] font-mono font-medium text-[#A1A1AA]">
            ⌘K
          </kbd>
        </div>

        {/* Theme Toggle Button */}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white hover:bg-[#E9EFF7] dark:hover:bg-[#0B1832] rounded-xl h-8 w-8 shrink-0"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <Moon className="w-4 h-4 text-[#1E3A8A] shrink-0" />
          )}
        </Button>

        {/* Notification Icon */}
        <Button
          variant="ghost"
          size="icon"
          className="relative text-[#A1A1AA] hover:text-white hover:bg-[#181818] rounded-xl h-8 w-8 shrink-0"
          title="Notifications"
        >
          <Bell className="w-4 h-4" />
          <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-white" />
        </Button>

        {/* User Avatar & Sign Out */}
        <div className="flex items-center gap-1.5 pl-1" title={user ? `${user.name} (${user.email})` : 'User'}>
          <Avatar fallback={initials} className="h-7 w-7 text-[10px] font-semibold bg-[#1E40AF] text-white border border-[#13294B] cursor-pointer hover:opacity-90 transition-opacity" />
          <Button
            variant="ghost"
            size="icon"
            onClick={requestLogout}
            className="text-[#475569] dark:text-[#94A3B8] hover:text-red-500 dark:hover:text-red-400 rounded-xl h-8 w-8 shrink-0"
            title="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </header>
  )
}
