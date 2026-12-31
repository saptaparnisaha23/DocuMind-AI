import { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ChevronsLeft,
  ChevronsRight,
  Plus,
  LayoutDashboard,
  Library,
  FolderKanban,
  FolderOpen,
  GitCompare,
  Clock3,
  Settings,
  FileSearch,
  Search,
  MessageSquare,
  Trash2,
  Loader2,
  Pin,
  Edit3,
  Check,
  X,
  LogOut,
} from 'lucide-react'
import { useLocation, Link, useSearchParams, useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Avatar } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'
import { useChatSessions, useDeleteChatSession, type ChatSessionItem } from '@/api/chat'

interface SidebarProps {
  isCollapsed: boolean
  setIsCollapsed: (collapsed: boolean) => void
  isMobileOpen: boolean
  setIsMobileOpen: (open: boolean) => void
}

export function Sidebar({
  isCollapsed,
  setIsCollapsed,
  isMobileOpen,
  setIsMobileOpen,
}: SidebarProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, requestLogout } = useAuth()

  const [searchParams] = useSearchParams()
  const currentSessionId = searchParams.get('session_id')

  const [showChatsDrawer, setShowChatsDrawer] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('documind_pinned_sessions')
      return saved ? new Set(JSON.parse(saved)) : new Set()
    } catch {
      return new Set()
    }
  })

  const [renamedTitles, setRenamedTitles] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('documind_renamed_sessions')
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  const [editingSessionId, setEditingSessionId] = useState<string | null>(null)
  const [editingTitleText, setEditingTitleText] = useState('')

  const { data: sessionsData, isLoading: isSessionsLoading } = useChatSessions()
  const deleteSessionMutation = useDeleteChatSession()

  const togglePinSession = (sessionId: string) => {
    setPinnedIds((prev) => {
      const next = new Set(prev)
      if (next.has(sessionId)) next.delete(sessionId)
      else next.add(sessionId)
      localStorage.setItem('documind_pinned_sessions', JSON.stringify(Array.from(next)))
      return next
    })
  }

  const startRenameSession = (sessionId: string, currentTitle: string) => {
    setEditingSessionId(sessionId)
    setEditingTitleText(currentTitle)
  }

  const saveRenameSession = (sessionId: string) => {
    if (editingTitleText.trim()) {
      setRenamedTitles((prev) => {
        const next = { ...prev, [sessionId]: editingTitleText.trim() }
        localStorage.setItem('documind_renamed_sessions', JSON.stringify(next))
        return next
      })
    }
    setEditingSessionId(null)
  }

  const groupedSessions = useMemo(() => {
    const rawList = sessionsData?.chats || []
    const filtered = rawList.filter((s) => {
      const displayTitle = renamedTitles[s.session_id] || s.title || s.session_id
      return (
        !searchQuery.trim() ||
        displayTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.session_id.toLowerCase().includes(searchQuery.toLowerCase())
      )
    })

    const now = new Date()
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    const yesterdayStart = todayStart - 86400000
    const sevenDaysAgo = todayStart - 6 * 86400000

    const pinned: Array<ChatSessionItem & { displayTitle: string }> = []
    const today: Array<ChatSessionItem & { displayTitle: string }> = []
    const yesterday: Array<ChatSessionItem & { displayTitle: string }> = []
    const last7Days: Array<ChatSessionItem & { displayTitle: string }> = []
    const older: Array<ChatSessionItem & { displayTitle: string }> = []

    filtered.forEach((s) => {
      const item = { ...s, displayTitle: renamedTitles[s.session_id] || s.title || s.session_id }
      if (pinnedIds.has(s.session_id)) {
        pinned.push(item)
        return
      }
      const createdTs = s.created_at ? new Date(s.created_at.replace(' ', 'T') + 'Z').getTime() : Date.now()
      if (createdTs >= todayStart) today.push(item)
      else if (createdTs >= yesterdayStart) yesterday.push(item)
      else if (createdTs >= sevenDaysAgo) last7Days.push(item)
      else older.push(item)
    })

    return { pinned, today, yesterday, last7Days, older }
  }, [sessionsData?.chats, searchQuery, pinnedIds, renamedTitles])

  const navItems = [
    { path: '/', label: 'Dashboard', icon: LayoutDashboard, exact: true },
    { path: '/chat', label: 'Chats', icon: MessageSquare, exact: false },
    { path: '/documents', label: 'Knowledge Library', icon: Library, exact: false },
    { path: '/workspace', label: 'Workspace', icon: FolderOpen, exact: true },
    { path: '/collections', label: 'Workspaces', icon: FolderKanban, exact: false },
    { path: '/compare', label: 'Analyze & Compare', icon: GitCompare, exact: false },
    { path: '/history', label: 'Activity', icon: Clock3, exact: false },
    { path: '/settings', label: 'Settings', icon: Settings, exact: false },
  ]

  const isPathActive = (path: string, exact: boolean) => {
    if (exact) return location.pathname === path
    return location.pathname === path || location.pathname.startsWith(`${path}/`)
  }

  const handleNewSession = () => {
    const newSessionId = `session_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
    navigate(`/chat?session_id=${newSessionId}`, { state: { newSession: Date.now() } })
    setIsMobileOpen(false)
  }

  const renderSessionGroup = (title: string, items: Array<ChatSessionItem & { displayTitle: string }>) => {
    if (!items.length) return null
    return (
      <div className="space-y-1">
        <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">{title}</p>
        {items.map((item) => {
          const isActive = location.pathname === '/chat' && currentSessionId === item.session_id
          const isEditing = editingSessionId === item.session_id
          return (
            <div
              key={item.session_id}
              className={cn(
                'group flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs transition-colors',
                isActive
                  ? 'bg-[#EFF6FF] dark:bg-[#172B45] text-[#171717] dark:text-[#F5F5F5] font-medium'
                  : 'text-[#64748B] dark:text-[#C0C0C0] hover:bg-[#F1F5F9] dark:hover:bg-[#242424] hover:text-[#171717] dark:hover:text-[#F8FAFC]'
              )}
            >
              {isEditing ? (
                <div className="flex items-center gap-1 flex-1 min-w-0">
                  <Input
                    value={editingTitleText}
                    onChange={(e) => setEditingTitleText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveRenameSession(item.session_id)
                      if (e.key === 'Escape') setEditingSessionId(null)
                    }}
                    className="h-6 text-xs px-1.5 bg-white dark:bg-[#242424]"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => saveRenameSession(item.session_id)}
                    className="p-0.5 text-emerald-600"
                    title="Save"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSessionId(null)}
                    className="p-0.5 text-[#64748B]"
                    title="Cancel"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      navigate(`/chat?session_id=${item.session_id}`)
                      setIsMobileOpen(false)
                    }}
                    className="flex items-center gap-2 flex-1 min-w-0 text-left"
                  >
                    <MessageSquare
                      className={cn(
                        'w-3.5 h-3.5 shrink-0',
                        isActive ? 'text-[#3B82F6]' : 'text-[#64748B]'
                      )}
                    />
                    <span className="truncate">{item.displayTitle}</span>
                  </button>
                  <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => togglePinSession(item.session_id)}
                      className={cn('p-1 rounded hover:bg-black/5 dark:hover:bg-white/10', pinnedIds.has(item.session_id) && 'text-[#3B82F6]')}
                      title="Pin"
                    >
                      <Pin className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startRenameSession(item.session_id, item.displayTitle)}
                      className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10"
                      title="Rename"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSessionMutation.mutate(item.session_id)}
                      className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-600"
                      title="Delete"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </>
              )}
            </div>
          )
        })}
      </div>
    )
  }

  const sidebarBody = (
    <div className="flex flex-col h-full bg-white dark:bg-[#171717] border-r border-[#E5E7EB] dark:border-[#383838] text-[#171717] dark:text-[#F5F5F5] select-none">
      {/* 1. Branding & Collapse Toggle */}
      <div className={cn('h-14 px-3.5 flex items-center border-b border-[#E5E7EB] dark:border-[#383838] shrink-0', isCollapsed ? 'justify-center' : 'justify-between')}>
        {!isCollapsed && (
          <Link to="/" onClick={() => setIsMobileOpen(false)} className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] dark:bg-[#172B45] border border-[#3B82F6]/20 flex items-center justify-center relative shrink-0">
              <FileSearch className="w-4 h-4 text-[#3B82F6]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#F5C451] absolute -top-0.5 -right-0.5" />
            </div>
            <div className="flex items-baseline gap-1 truncate">
              <span className="font-bold text-sm tracking-tight text-[#171717] dark:text-[#F5F5F5]">DocuMind</span>
              <span className="font-bold text-sm tracking-tight text-[#3B82F6]">AI</span>
            </div>
          </Link>
        )}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setIsCollapsed(!isCollapsed)}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden md:flex h-7 w-7 text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:hover:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#242424] rounded-lg"
        >
          {isCollapsed ? <ChevronsRight className="w-4 h-4" /> : <ChevronsLeft className="w-4 h-4" />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setIsMobileOpen(false)}
          aria-label="Close navigation menu"
          className="md:hidden h-7 w-7 text-[#64748B]"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>

      {/* 2. New AI Session Button */}
      <div className="p-3 shrink-0">
        <Button
          onClick={handleNewSession}
          className={cn(
            'w-full h-9 rounded-lg bg-[#171717] hover:bg-[#262626] text-white dark:bg-[#242424] dark:hover:bg-[#2E2E2E] dark:text-[#F5F5F5] border border-transparent dark:border-[#383838] font-medium text-xs shadow-none transition-colors flex items-center justify-center gap-2',
            isCollapsed && 'px-0'
          )}
          title="New AI Session"
        >
          <Plus className="w-4 h-4 shrink-0" />
          {!isCollapsed && <span>New AI Session</span>}
        </Button>
      </div>

      {/* 3. Scrollable Primary Navigation + Optional Chat History */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-4">
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon
            const active = isPathActive(item.path, item.exact)
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setIsMobileOpen(false)}
                title={isCollapsed ? item.label : undefined}
                className={cn(
                  'flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors',
                  active
                    ? 'bg-[#EFF6FF] dark:bg-[#172B45] text-[#171717] dark:text-[#F5F5F5] font-semibold'
                    : 'text-[#64748B] dark:text-[#C0C0C0] hover:bg-[#F8FAFC] dark:hover:bg-[#242424] hover:text-[#171717] dark:hover:text-[#F8FAFC] font-medium',
                  isCollapsed && 'justify-center px-0'
                )}
              >
                <Icon
                  className={cn(
                    'w-4 h-4 shrink-0',
                    active ? 'text-[#3B82F6]' : 'text-[#64748B]'
                  )}
                />
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </Link>
            )
          })}
        </nav>

        {/* Recent Chats Accordion inside Sidebar */}
        {!isCollapsed && (
          <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#383838] space-y-2">
            <button
              type="button"
              onClick={() => setShowChatsDrawer((prev) => !prev)}
              className="w-full px-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:hover:text-white"
            >
              <span>Recent Sessions</span>
              <span className="text-[10px] font-mono bg-[#F8FAFC] dark:bg-[#242424] px-1.5 py-0.5 rounded border border-[#E5E7EB] dark:border-[#383838]">
                {(sessionsData?.chats || []).length}
              </span>
            </button>

            {(showChatsDrawer || location.pathname === '/chat') && (
              <div className="space-y-2.5">
                <div className="relative px-1">
                  <Search className="w-3 h-3 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter chats..."
                    className="h-7 pl-7 text-xs bg-[#F8FAFC] dark:bg-[#242424] border-[#E5E7EB] dark:border-[#383838] rounded-md"
                  />
                </div>

                {isSessionsLoading ? (
                  <div className="flex items-center justify-center py-4 text-[#64748B]">
                    <Loader2 className="w-4 h-4 animate-spin" />
                  </div>
                ) : (sessionsData?.chats || []).length === 0 ? (
                  <p className="px-2 py-2 text-xs text-[#64748B]">No chat sessions yet.</p>
                ) : (
                  <div className="space-y-2.5 max-h-60 overflow-y-auto pr-0.5">
                    {renderSessionGroup('Pinned', groupedSessions.pinned)}
                    {renderSessionGroup('Today', groupedSessions.today)}
                    {renderSessionGroup('Yesterday', groupedSessions.yesterday)}
                    {renderSessionGroup('Last 7 Days', groupedSessions.last7Days)}
                    {renderSessionGroup('Older', groupedSessions.older)}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Bottom User Card (no duplicate workspace statistics) */}
      <div className="p-3 border-t border-[#E5E7EB] dark:border-[#383838] shrink-0">
        <div className={cn('flex items-center gap-2', isCollapsed ? 'justify-center' : 'justify-between')}>
          <div className="flex items-center gap-2 min-w-0">
            <Avatar
              fallback={(user?.name || 'U').slice(0, 2).toUpperCase()}
              className="h-7 w-7 text-[11px] font-semibold bg-[#EFF6FF] dark:bg-[#172B45] text-[#3B82F6] dark:text-[#60A5FA] border border-[#3B82F6]/20 shrink-0"
            />
            {!isCollapsed && (
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#171717] dark:text-[#F5F5F5] truncate">
                  {user?.name || 'Demo User'}
                </p>
                <p className="text-[10px] text-[#64748B] dark:text-[#C0C0C0] truncate">{user?.email || 'workspace'}</p>
              </div>
            )}
          </div>
          {!isCollapsed && (
            <Button
              variant="ghost"
              size="icon"
              onClick={requestLogout}
              className="h-7 w-7 text-[#64748B] dark:text-[#C0C0C0] hover:text-red-500 rounded-md shrink-0"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden md:block shrink-0 transition-all duration-200 sticky top-0 h-screen',
          isCollapsed ? 'w-16' : 'w-64'
        )}
      >
        {sidebarBody}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {isMobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileOpen(false)}
              className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.2 }}
              className="relative w-68 max-w-[85vw] h-full z-10"
            >
              {sidebarBody}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  )
}
