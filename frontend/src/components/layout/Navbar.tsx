import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Search, Menu, Sun, Moon, LogOut } from 'lucide-react'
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
  '/chat': 'Chats',
  '/documents': 'Knowledge Library',
  '/workspace': 'Workspace',
  '/compare': 'Analyze & Compare',
  '/collections': 'Workspaces',
  '/history': 'Activity',
  '/settings': 'Settings',
}

export function Navbar({ onMobileMenuClick }: NavbarProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { theme, setTheme } = useTheme()
  const { user, requestLogout } = useAuth()
  const [globalQuery, setGlobalQuery] = useState('')
  const searchInputRef = useRef<HTMLInputElement>(null)

  const currentTitle = location.pathname.startsWith('/collections/')
    ? 'Workspace Detail'
    : routeTitles[location.pathname] || 'Workspace'

  const initials = (user?.name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchInputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const q = globalQuery.trim()
    navigate(q ? `/documents?q=${encodeURIComponent(q)}` : '/documents')
  }

  return (
    <header className="h-14 px-4 md:px-6 flex items-center justify-between gap-3 sticky top-0 z-20 bg-white/95 dark:bg-[#171717]/95 backdrop-blur-md border-b border-[#E5E7EB] dark:border-[#383838] text-[#171717] dark:text-[#F5F5F5] select-none">
      {/* Left: Mobile Menu + Page Title + AI Ready */}
      <div className="flex items-center gap-3 min-w-0">
        <Button
          variant="ghost"
          size="icon"
          onClick={onMobileMenuClick}
          aria-label="Open navigation menu"
          className="md:hidden text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:hover:text-white h-8 w-8 shrink-0"
        >
          <Menu className="w-4 h-4" />
        </Button>

        <div className="flex items-center gap-2.5 min-w-0">
          <h1 className="font-semibold text-base sm:text-lg text-[#171717] dark:text-[#F5F5F5] tracking-tight truncate">
            {currentTitle}
          </h1>
          <BackendStatusIndicator />
        </div>
      </div>

      {/* Right: Functional Document Search, Theme Toggle, Profile & Logout */}
      <div className="flex items-center gap-2">
        <form onSubmit={handleSearchSubmit} className="relative hidden sm:block w-52 md:w-72">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#C0C0C0] pointer-events-none" />
          <Input
            ref={searchInputRef}
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
            placeholder="Search documents..."
            className="pl-9 pr-11 bg-[#F8FAFC] dark:bg-[#242424] border-[#E5E7EB] dark:border-[#383838] text-xs h-8 rounded-lg text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#64748B] dark:text-[#C0C0C0] focus-visible:ring-[#3B82F6]/30"
          />
          <kbd className="hidden md:inline-flex absolute right-2 top-1/2 -translate-y-1/2 items-center rounded border border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#171717] px-1.5 py-0.5 text-[10px] font-mono text-[#64748B]">
            ⌘K
          </kbd>
        </form>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:hover:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#242424] rounded-lg h-8 w-8 shrink-0"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-[#F5C451]" />
          ) : (
            <Moon className="w-4 h-4 text-[#171717]" />
          )}
        </Button>

        <div
          className="flex items-center gap-1.5 pl-1"
          title={user ? `${user.name} (${user.email})` : 'Workspace User'}
        >
          <Avatar
            fallback={initials}
            className="h-7 w-7 text-[11px] font-semibold bg-[#171717] dark:bg-[#3B82F6] text-white border border-[#E5E7EB] dark:border-[#383838]"
          />
          <Button
            variant="ghost"
            size="icon"
            onClick={requestLogout}
            className="text-[#64748B] dark:text-[#C0C0C0] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg h-8 w-8 shrink-0"
            title="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </header>
  )
}
