import { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  ChevronsLeft, 
  ChevronsRight, 
  Plus,
  Compass,
  Library, 
  Boxes, 
  GitCompare, 
  Clock3, 
  Sliders, 
  Brain,
  Search,
  MessageSquare,
  Trash2,
  Loader2,
  Pin,
  Edit3,
  Check,
  X,
  MessageCircle,
  FolderKanban,
  LogOut,
  FileCheck2,
  Layers,
  Database
} from 'lucide-react'
import { useLocation, Link, useSearchParams, useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { useDocumentsList } from '@/api/documents'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Avatar } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'
import { useChatSessions, useDeleteChatSession } from '@/api/chat'
import type { ChatSessionItem } from '@/api/chat'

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
  setIsMobileOpen 
}: SidebarProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, requestLogout } = useAuth()
  const { data: docsData } = useDocumentsList()
  const stats = docsData?.stats ?? {
    files: docsData?.count ?? 0,
    pages: 0,
    chunks: 0,
    storage_bytes: 0,
    storage_mb: 0,
  }
  const storagePct = Math.min(100, Math.max(stats.files > 0 ? 2 : 0, (stats.storage_mb / 100) * 100))
  const [searchParams] = useSearchParams()
  const currentSessionId = searchParams.get('session_id')

  // 1. Dual-Mode State Persisted in LocalStorage ('chats' | 'workspace')
  const [sidebarMode, setSidebarMode] = useState<'chats' | 'workspace'>(() => {
    return (localStorage.getItem('documind_sidebar_mode') as 'chats' | 'workspace') || 'chats'
  })

  const [searchQuery, setSearchQuery] = useState('')

  // 2. Pinned & Renamed Sessions Local Storage State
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

  // Inline Title Editing State
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null)
  const [editingTitleText, setEditingTitleText] = useState('')

  const { data: sessionsData, isLoading: isSessionsLoading } = useChatSessions()
  const deleteSessionMutation = useDeleteChatSession()

  const handleModeChange = (mode: 'chats' | 'workspace') => {
    setSidebarMode(mode)
    localStorage.setItem('documind_sidebar_mode', mode)
  }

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

  // Group Filtered Sessions by Timeframe (Pinned, Today, Yesterday, Last 7 Days, Last Month)
  const groupedSessions = useMemo(() => {
    const rawList = sessionsData?.chats || []
    const filtered = rawList.filter(s => {
      const displayTitle = renamedTitles[s.session_id] || s.title || s.session_id
      return !searchQuery.trim() || 
        displayTitle.toLowerCase().includes(searchQuery.toLowerCase()) || 
        s.session_id.toLowerCase().includes(searchQuery.toLowerCase())
    })

    const now = new Date()
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    const yesterdayStart = todayStart - 86400000
    const sevenDaysAgo = todayStart - 6 * 86400000

    const pinned: Array<ChatSessionItem & { displayTitle: string }> = []
    const today: Array<ChatSessionItem & { displayTitle: string }> = []
    const yesterday: Array<ChatSessionItem & { displayTitle: string }> = []
    const last7Days: Array<ChatSessionItem & { displayTitle: string }> = []
    const lastMonth: Array<ChatSessionItem & { displayTitle: string }> = []

    for (const s of filtered) {
      const displayTitle = renamedTitles[s.session_id] || s.title || 'Untitled Session'
      const item = { ...s, displayTitle }

      if (pinnedIds.has(s.session_id)) {
        pinned.push(item)
        continue
      }

      const createdTime = s.created_at ? new Date(s.created_at.replace(' ', 'T')).getTime() : Date.now()

      if (createdTime >= todayStart) {
        today.push(item)
      } else if (createdTime >= yesterdayStart) {
        yesterday.push(item)
      } else if (createdTime >= sevenDaysAgo) {
        last7Days.push(item)
      } else {
        lastMonth.push(item)
      }
    }

    return { pinned, today, yesterday, last7Days, lastMonth }
  }, [sessionsData?.chats, searchQuery, pinnedIds, renamedTitles])

  const navItems = [
    { label: 'Dashboard', icon: Compass, path: '/' },
    { label: 'Knowledge Library', icon: Library, path: '/documents' },
    { label: 'Workspaces', icon: Boxes, path: '/collections' },
    { label: 'Analyze & Compare', icon: GitCompare, path: '/compare' },
    { label: 'Activity', icon: Clock3, path: '/history' },
    { label: 'Settings', icon: Sliders, path: '/settings' },
  ]

  // Render individual chat session item card
  const renderSessionCard = (session: ChatSessionItem & { displayTitle: string }) => {
    const isSelected = currentSessionId === session.session_id
    const isPinned = pinnedIds.has(session.session_id)
    const isEditing = editingSessionId === session.session_id

    if (isEditing) {
      return (
        <div key={session.session_id} className="flex items-center gap-1 p-1 rounded-xl bg-[#1C1C1C] border border-[#333333]">
          <Input
            value={editingTitleText}
            onChange={(e) => setEditingTitleText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && saveRenameSession(session.session_id)}
            autoFocus
            className="h-7 text-xs bg-[#111111] border-[#2A2A2A] text-white px-2 py-0 focus-visible:ring-1 focus-visible:ring-white"
          />
          <button
            onClick={() => saveRenameSession(session.session_id)}
            className="p-1 rounded text-emerald-400 hover:bg-[#2A2A2A]"
            title="Save Title"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setEditingSessionId(null)}
            className="p-1 rounded text-[#71717A] hover:bg-[#2A2A2A]"
            title="Cancel"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )
    }

    return (
      <div
        key={session.session_id}
        className={cn(
          "group relative flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all border select-none cursor-pointer",
          isSelected
            ? "bg-[#09090B] text-white border-[#09090B] dark:bg-white dark:text-black dark:border-white font-semibold shadow-xs"
            : "bg-white dark:bg-[#0A0A0A] border-[#E2E8F0] dark:border-[#262626] text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-white hover:bg-[#F4F4F5] dark:hover:bg-[#141414]"
        )}
      >
        <Link
          to={`/chat?session_id=${encodeURIComponent(session.session_id)}`}
          className="flex items-center gap-2.5 min-w-0 flex-1"
        >
          <MessageSquare className={cn("w-3.5 h-3.5 shrink-0 transition-colors", isSelected ? "text-white" : "text-[#667386] group-hover:text-[#F5F7FA]")} />
          <span className="truncate text-xs font-medium max-w-[120px]" title={session.displayTitle}>
            {session.displayTitle}
          </span>
        </Link>

        {/* Hover Quick Actions */}
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              togglePinSession(session.session_id)
            }}
            className={cn(
              "p-1 rounded-md transition-colors",
              isPinned
                ? "text-amber-400 bg-amber-400/10"
                : isSelected
                ? "hover:bg-black/10 text-black"
                : "hover:bg-[#262626] text-[#71717A] hover:text-white"
            )}
            title={isPinned ? "Unpin session" : "Pin session"}
          >
            <Pin className={cn("w-3 h-3", isPinned && "fill-current")} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              startRenameSession(session.session_id, session.displayTitle)
            }}
            className={cn(
              "p-1 rounded-md transition-colors",
              isSelected ? "hover:bg-black/10 text-black" : "hover:bg-[#262626] text-[#71717A] hover:text-white"
            )}
            title="Rename session"
          >
            <Edit3 className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              deleteSessionMutation.mutate(session.session_id)
            }}
            className={cn(
              "p-1 rounded-md transition-colors",
              isSelected ? "hover:bg-black/10 text-black" : "hover:bg-[#262626] text-[#71717A] hover:text-red-400"
            )}
            title="Delete session"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    )
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0D0D0D] border-r border-[#262626] select-none text-neutral-300">
      {/* 1. Brand Header */}
      <div className="h-14 px-3.5 flex items-center justify-between border-b border-[#262626] relative shrink-0">
        <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
          <div className="w-7 h-7 rounded-lg bg-[#7C3AED] flex items-center justify-center text-white shrink-0 shadow-xs">
            <Brain className="w-4 h-4" />
          </div>
          <AnimatePresence mode="wait">
            {!isCollapsed && (
              <motion.span
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.15 }}
                className="font-bold text-sm text-white whitespace-nowrap tracking-tight"
              >
                DocuMind-AI
              </motion.span>
            )}
          </AnimatePresence>
        </Link>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="hidden md:flex h-7 w-7 text-[#A1A1AA] hover:text-white hover:bg-[#181818] rounded-lg shrink-0"
          title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
        >
          {isCollapsed ? <ChevronsRight className="w-4 h-4" /> : <ChevronsLeft className="w-4 h-4" />}
        </Button>
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 flex flex-col justify-between overflow-y-auto px-2.5 py-3 space-y-4 scrollbar-thin">
        <div className="space-y-3">
          {/* 2. Primary Action Button: + New AI Session */}
          <Button
            type="button"
            onClick={() => {
              setIsMobileOpen(false)
              navigate('/chat', { state: { newSession: Date.now() } })
            }}
            className={cn(
              "w-full bg-[#4F6BED] hover:bg-[#617BF2] text-white font-semibold text-sm sm:text-base h-9 rounded-xl flex items-center gap-2 shadow-xs transition-colors border-0",
              isCollapsed ? "justify-center px-0" : "justify-start px-3"
            )}
            title={isCollapsed ? "Start AI Session" : undefined}
          >
            <Plus className="w-4 h-4 shrink-0 stroke-[2.5]" />
            {!isCollapsed && <span>New AI Session</span>}
          </Button>

          {!isCollapsed ? (
            <>
              {/* 3. Top Mode Segmented Switch: 💬 Chats | 📚 Workspace */}
              <div className="grid grid-cols-2 p-0.5 rounded-xl bg-[#0E131C] border border-[#293241] text-xs">
                <button
                  type="button"
                  onClick={() => handleModeChange('chats')}
                  className={cn(
                    "py-1.5 rounded-lg text-[11px] font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer",
                    sidebarMode === 'chats'
                      ? "bg-[#4F6BED] text-white font-semibold shadow-xs"
                      : "text-[#9AA6B5] hover:text-[#F5F7FA]"
                  )}
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Chats</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('workspace')}
                  className={cn(
                    "py-1.5 rounded-lg text-[11px] font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer",
                    sidebarMode === 'workspace'
                      ? "bg-[#4F6BED] text-white font-semibold shadow-xs"
                      : "text-[#9AA6B5] hover:text-[#F5F7FA]"
                  )}
                >
                  <FolderKanban className="w-3.5 h-3.5" />
                  <span>Workspace</span>
                </button>
              </div>

              {/* Dynamic Animated Content Container */}
              <AnimatePresence mode="wait">
                {sidebarMode === 'chats' ? (
                  /* ====================================================
                     CHATS MODE: Conversation History Only
                     ==================================================== */
                  <motion.div
                    key="chats-mode"
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 6 }}
                    transition={{ duration: 0.15 }}
                    className="space-y-3 pt-1"
                  >
                    {/* Search Conversations Input */}
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#71717A] pointer-events-none" />
                      <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search conversations..."
                        className="pl-8 bg-[#141414] border-[#262626] text-xs h-8 rounded-xl text-white placeholder:text-[#71717A] focus-visible:ring-white/20"
                      />
                    </div>

                    {/* Grouped Session List */}
                    <div className="space-y-3 pt-1 max-h-[380px] overflow-y-auto scrollbar-thin pr-0.5">
                      {isSessionsLoading ? (
                        <div className="p-3 text-center text-xs text-[#71717A] flex items-center justify-center gap-2">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                          <span>Loading conversations...</span>
                        </div>
                      ) : (sessionsData?.chats || []).length === 0 ? (
                        <div className="p-3 text-center text-[11px] text-[#71717A] bg-[#141414] rounded-xl border border-[#262626]">
                          No conversation history.
                        </div>
                      ) : (
                        <>
                          {/* Pinned */}
                          {groupedSessions.pinned.length > 0 && (
                            <div className="space-y-1">
                              <div className="px-1 text-[10px] font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-1">
                                <Pin className="w-2.5 h-2.5 fill-current" />
                                <span>Pinned</span>
                              </div>
                              <div className="space-y-1">{groupedSessions.pinned.map(renderSessionCard)}</div>
                            </div>
                          )}

                          {/* Today */}
                          {groupedSessions.today.length > 0 && (
                            <div className="space-y-1">
                              <div className="px-1 text-[10px] font-semibold text-[#71717A] uppercase tracking-wider">
                                Today
                              </div>
                              <div className="space-y-1">{groupedSessions.today.map(renderSessionCard)}</div>
                            </div>
                          )}

                          {/* Yesterday */}
                          {groupedSessions.yesterday.length > 0 && (
                            <div className="space-y-1">
                              <div className="px-1 text-[10px] font-semibold text-[#71717A] uppercase tracking-wider">
                                Yesterday
                              </div>
                              <div className="space-y-1">{groupedSessions.yesterday.map(renderSessionCard)}</div>
                            </div>
                          )}

                          {/* Last 7 Days */}
                          {groupedSessions.last7Days.length > 0 && (
                            <div className="space-y-1">
                              <div className="px-1 text-[10px] font-semibold text-[#71717A] uppercase tracking-wider">
                                Last 7 Days
                              </div>
                              <div className="space-y-1">{groupedSessions.last7Days.map(renderSessionCard)}</div>
                            </div>
                          )}

                          {/* Last Month */}
                          {groupedSessions.lastMonth.length > 0 && (
                            <div className="space-y-1">
                              <div className="px-1 text-[10px] font-semibold text-[#71717A] uppercase tracking-wider">
                                Last Month
                              </div>
                              <div className="space-y-1">{groupedSessions.lastMonth.map(renderSessionCard)}</div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </motion.div>
                ) : (
                  /* ====================================================
                     WORKSPACE MODE: Application Navigation Only
                     ==================================================== */
                  <motion.div
                    key="workspace-mode"
                    initial={{ opacity: 0, x: 6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ duration: 0.15 }}
                    className="space-y-3 pt-1"
                  >
                    {/* Search Workspace Input */}
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#71717A] pointer-events-none" />
                      <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search workspace..."
                        className="pl-8 bg-[#141414] border-[#262626] text-xs h-8 rounded-xl text-white placeholder:text-[#71717A] focus-visible:ring-white/20"
                      />
                    </div>

                    {/* Navigation Links */}
                    <div className="pt-1 space-y-1">
                      {navItems
                        .filter((item) => !searchQuery.trim() || item.label.toLowerCase().includes(searchQuery.toLowerCase()))
                        .map((item) => {
                          const isActive = location.pathname === item.path
                          return (
                            <Link key={item.path} to={item.path}>
                              <div
                                className={cn(
                                  "flex items-center gap-3 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors group relative",
                                  isActive
                                    ? "bg-[#4F6BED] text-white font-semibold shadow-xs"
                                    : "text-[#52525B] dark:text-[#9AA6B5] hover:text-[#09090B] dark:hover:text-[#F5F7FA] hover:bg-[#F4F4F5] dark:hover:bg-[#1A2230]"
                                )}
                              >
                                <item.icon className={cn("w-4 h-4 shrink-0 transition-colors", isActive ? "text-white" : "text-[#52525B] dark:text-[#9AA6B5] group-hover:text-[#09090B] dark:group-hover:text-[#F5F7FA]")} />
                                <span className="truncate">{item.label}</span>
                              </div>
                            </Link>
                          )
                        })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          ) : (
            /* Collapsed Nav Icons */
            <div className="flex flex-col items-center gap-2 py-2 border-b border-[#293241]">
              {navItems.map((item) => {
                const isActive = location.pathname === item.path
                return (
                  <Link key={item.path} to={item.path}>
                    <div
                      className={cn(
                        "p-2 rounded-xl text-xs transition-colors flex items-center justify-center",
                        isActive ? "bg-[#4F6BED] text-white font-semibold" : "text-[#52525B] dark:text-[#9AA6B5] hover:text-[#09090B] dark:hover:text-[#F5F7FA] hover:bg-[#F4F4F5] dark:hover:bg-[#1A2230]"
                      )}
                      title={item.label}
                    >
                      <item.icon className="w-4 h-4 shrink-0" />
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </div>

        {/* Workspace Overview Stats (Live from uploaded documents) */}
        {!isCollapsed && (
          <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#262626] space-y-2.5 mt-auto">
            <div className="px-1 text-[10px] font-semibold text-[#71717A] uppercase tracking-wider">
              Workspace Overview
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 rounded-xl bg-white dark:bg-[#0A0A0A] border border-[#E2E8F0] dark:border-[#262626] space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                  <FileCheck2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Files</span>
                </div>
                <div className="text-lg font-bold text-[#09090B] dark:text-white leading-none">{stats.files}</div>
                <div className="text-[10px] text-[#71717A]">Indexed</div>
              </div>

              <div className="p-2.5 rounded-xl bg-white dark:bg-[#0A0A0A] border border-[#E2E8F0] dark:border-[#262626] space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                  <Library className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span>Pages</span>
                </div>
                <div className="text-lg font-bold text-[#09090B] dark:text-white leading-none">{stats.pages}</div>
                <div className="text-[10px] text-[#71717A]">Total</div>
              </div>

              <div className="p-2.5 rounded-xl bg-white dark:bg-[#0A0A0A] border border-[#E2E8F0] dark:border-[#262626] space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                  <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Chunks</span>
                </div>
                <div className="text-lg font-bold text-[#09090B] dark:text-white leading-none">{stats.chunks}</div>
                <div className="text-[10px] text-[#71717A]">Total</div>
              </div>

              <div className="p-2.5 rounded-xl bg-white dark:bg-[#0A0A0A] border border-[#E2E8F0] dark:border-[#262626] space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                  <Database className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Storage</span>
                </div>
                <div className="text-base font-bold text-[#09090B] dark:text-white leading-none">
                  {stats.storage_mb.toFixed(2)} <span className="text-[10px] font-semibold">MB</span>
                </div>
                <div className="text-[10px] text-[#71717A]">Used</div>
              </div>
            </div>

            {/* Storage Progress Bar */}
            <div className="pt-1 space-y-1.5 px-0.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-semibold text-[#71717A] uppercase tracking-wider">Storage Used</span>
                <span className="font-mono text-[#09090B] dark:text-white font-medium">
                  {stats.storage_mb.toFixed(2)} MB / 100 MB
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] dark:bg-[#262626] overflow-hidden">
                <div
                  className="h-full bg-[#09090B] dark:bg-white rounded-full transition-all duration-300"
                  style={{ width: `${storagePct}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* User Profile Footer */}
      <div className="p-2.5 border-t border-[#262626] shrink-0">
        <div className={cn("flex items-center justify-between gap-2 p-2 rounded-xl bg-[#141414] border border-[#262626]", isCollapsed && "justify-center p-1")}>
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar
              fallback={(user?.name || 'U').split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()}
              className="h-7 w-7 text-[10px] shrink-0 bg-[#1E40AF] text-white border border-[#13294B]"
            />
            {!isCollapsed && (
              <div className="flex flex-col truncate text-left">
                <span className="text-xs font-semibold text-white truncate">{user?.name || 'User'}</span>
                <span className="text-[10px] text-[#A1A1AA] truncate">{user?.email || ''}</span>
              </div>
            )}
          </div>
          {!isCollapsed && (
            <Button
              variant="ghost"
              size="icon"
              onClick={requestLogout}
              className="h-7 w-7 shrink-0 text-[#A1A1AA] hover:text-red-400"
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
      <motion.aside
        animate={{ width: isCollapsed ? 64 : 240 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        className="hidden md:block h-screen sticky top-0 z-30 shrink-0"
      >
        {sidebarContent}
      </motion.aside>

      <AnimatePresence>
        {isMobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileOpen(false)}
              className="fixed inset-0 bg-black/80 backdrop-blur-xs z-40 md:hidden"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="fixed left-0 top-0 bottom-0 w-64 z-50 md:hidden"
            >
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}

