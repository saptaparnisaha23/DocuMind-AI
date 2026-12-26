import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Link, useNavigate } from 'react-router-dom'
import {
  Clock3,
  MessageSquare,
  Search,
  Plus,
  Clock,
  Trash2,
  ArrowRight,
  Loader2
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useChatSessions, useDeleteChatSession, useDeleteAllChatSessions } from '@/api/chat'
import { useToast } from '@/components/ui/toast'

export default function History() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { data: sessionsData, isLoading } = useChatSessions()
  const deleteSessionMutation = useDeleteChatSession()
  const deleteAllMutation = useDeleteAllChatSessions()
  const [searchQuery, setSearchQuery] = useState('')
  const [confirmClearAll, setConfirmClearAll] = useState(false)

  const renamedTitles = useMemo<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('documind_renamed_sessions')
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  }, [])

  const filteredSessions = useMemo(() => {
    const rawList = sessionsData?.chats || []
    const q = searchQuery.trim().toLowerCase()
    return rawList
      .map((s) => ({
        ...s,
        displayTitle: renamedTitles[s.session_id] || s.title || s.session_id,
      }))
      .filter(
        (s) =>
          !q ||
          s.displayTitle.toLowerCase().includes(q) ||
          s.session_id.toLowerCase().includes(q)
      )
  }, [sessionsData?.chats, searchQuery, renamedTitles])

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6 max-w-6xl mx-auto pb-12 text-white"
    >
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-[#262626] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#1D1D1D] text-white flex items-center justify-center border border-[#262626]">
              <Clock3 className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-white">Activity Log</h1>
          </div>
          <p className="text-xs text-[#A1A1AA]">
            Review, resume, or manage past interactive Q&A conversations across your documents.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {(sessionsData?.chats || []).length > 0 && (
            <Button
              variant="outline"
              onClick={() => setConfirmClearAll(true)}
              disabled={deleteAllMutation.isPending}
              className="h-9 px-3.5 text-xs font-semibold border-[#262626] bg-[#141414] hover:bg-red-950/50 hover:border-red-500/40 text-[#A1A1AA] hover:text-red-400 rounded-xl flex items-center gap-2"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove All Chats</span>
            </Button>
          )}
          <Button
            onClick={() => navigate('/chat', { state: { newSession: Date.now() } })}
            className="h-9 px-4 text-xs font-semibold bg-white text-black hover:bg-[#F4F4F5] rounded-xl flex items-center gap-2 border-0"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Start New Chat</span>
          </Button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex items-center gap-3 bg-[#111111] p-3 rounded-2xl border border-[#262626]">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#737373] pointer-events-none" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chat sessions by query text..."
            className="pl-9 bg-[#141414] border-[#262626] text-xs h-8 text-white placeholder:text-[#737373] rounded-xl focus-visible:ring-white/20"
          />
        </div>
        <span className="text-[11px] text-[#A1A1AA] font-mono">
          {filteredSessions.length} {filteredSessions.length === 1 ? 'session' : 'sessions'}
        </span>
      </div>

      {/* Sessions List or Empty State */}
      {isLoading ? (
        <Card className="border-[#262626] bg-[#151515] p-10 text-center rounded-2xl">
          <div className="py-10 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-6 h-6 animate-spin text-white" />
            <p className="text-xs text-[#A1A1AA]">Loading chat history...</p>
          </div>
        </Card>
      ) : filteredSessions.length === 0 ? (
        <Card className="border-[#262626] bg-[#151515] p-10 text-center rounded-2xl">
          <div className="py-12 flex flex-col items-center justify-center space-y-4 max-w-md mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-white">
              <Clock className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold text-white tracking-tight">No Chat History Found</h2>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">
                {searchQuery
                  ? 'No chat sessions match your search query.'
                  : "You haven't conducted any Q&A sessions yet. Past chat threads, citations, and answers will be saved here."}
              </p>
            </div>
            <Link to="/chat">
              <Button size="sm" className="h-9 px-5 text-xs bg-white text-black hover:bg-[#F4F4F5] rounded-xl flex items-center gap-2 font-medium border-0">
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Start First Chat Session</span>
              </Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {filteredSessions.map((session) => (
            <Card
              key={session.session_id}
              onClick={() => navigate(`/chat?session_id=${encodeURIComponent(session.session_id)}`)}
              className="border-[#262626] bg-[#151515] hover:bg-[#1A1A1A] hover:border-[#404040] transition-all rounded-2xl p-4 cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-[#1D1D1D] border border-[#262626] flex items-center justify-center text-white shrink-0">
                    <MessageSquare className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className="text-sm font-semibold text-white truncate">
                      {session.displayTitle}
                    </h3>
                    <div className="flex items-center gap-3 text-[11px] text-[#A1A1AA]">
                      <span>{session.messages} {session.messages === 1 ? 'message' : 'messages'}</span>
                      <span>·</span>
                      <span className="font-mono">{session.created_at}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      deleteSessionMutation.mutate(session.session_id)
                    }}
                    className="p-2 rounded-xl text-[#A1A1AA] hover:text-white hover:bg-[#262626] transition-colors"
                    title="Delete chat session"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#A1A1AA] group-hover:text-white transition-colors px-2">
                    <span>Resume</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {confirmClearAll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <Card className="w-full max-w-md border-[#262626] bg-[#121212] p-6 rounded-2xl space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-white">Remove All Chat History?</h3>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">
                This will permanently delete all saved conversations and chat messages. This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setConfirmClearAll(false)}
                className="h-9 px-4 text-xs border-[#262626] bg-[#181818] text-white hover:bg-[#262626] rounded-xl"
              >
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  try {
                    await deleteAllMutation.mutateAsync()
                    localStorage.removeItem('documind_pinned_sessions')
                    localStorage.removeItem('documind_renamed_sessions')
                    toast.success('Cleared', 'All chat history has been removed.')
                    setConfirmClearAll(false)
                  } catch {
                    toast.error('Error', 'Failed to remove all chats.')
                  }
                }}
                disabled={deleteAllMutation.isPending}
                className="h-9 px-4 text-xs bg-red-600 hover:bg-red-700 text-white rounded-xl border-0 font-semibold"
              >
                {deleteAllMutation.isPending ? 'Removing...' : 'Remove All Chats'}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </motion.div>
  )
}
