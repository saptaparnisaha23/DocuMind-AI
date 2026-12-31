import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Clock3,
  MessageSquare,
  Search,
  Plus,
  Trash2,
  ArrowRight,
  Loader2,
  AlertTriangle,
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EmptyState } from '@/components/ui/empty-state'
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
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E7EB] dark:border-[#333333] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] dark:bg-[#172B45] flex items-center justify-center">
              <Clock3 className="w-4 h-4 text-[#3B82F6]" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
              Activity
            </h1>
          </div>
          <p className="text-xs text-[#64748B]">
            Review, resume, or clean up past document Q&A sessions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {(sessionsData?.chats || []).length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmClearAll(true)}
              disabled={deleteAllMutation.isPending}
              className="h-9 px-3.5 text-xs border-[#E5E7EB] dark:border-[#333333] bg-white dark:bg-[#242424] text-[#64748B] dark:text-[#B3B3B3] hover:text-red-600 hover:border-red-300 rounded-lg"
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" />
              Remove All Chats
            </Button>
          )}
          <Button
            onClick={() => navigate('/chat', { state: { newSession: Date.now() } })}
            className="h-9 px-4 text-xs font-medium bg-[#171717] hover:bg-[#262626] dark:bg-white dark:hover:bg-[#E2E8F0] text-white dark:text-[#171717] rounded-lg"
          >
            <Plus className="w-3.5 h-3.5 mr-1.5" />
            New AI Session
          </Button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex items-center justify-between gap-3 bg-white dark:bg-[#242424] p-3 rounded-xl border border-[#E5E7EB] dark:border-[#333333]">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#B3B3B3] pointer-events-none" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chat sessions..."
            className="pl-9 bg-[#F8FAFC] dark:bg-[#242424] border-[#E5E7EB] dark:border-[#333333] text-xs h-8 rounded-lg"
          />
        </div>
        <span className="text-xs text-[#64748B] dark:text-[#B3B3B3] font-mono">
          {filteredSessions.length} {filteredSessions.length === 1 ? 'session' : 'sessions'}
        </span>
      </div>

      {/* Sessions List */}
      {isLoading ? (
        <Card className="border-[#E5E7EB] dark:border-[#333333] bg-white dark:bg-[#242424] p-10 text-center rounded-xl shadow-none">
          <div className="py-8 flex flex-col items-center justify-center space-y-2">
            <Loader2 className="w-5 h-5 animate-spin text-[#3B82F6]" />
            <p className="text-xs text-[#64748B]">Loading chat history...</p>
          </div>
        </Card>
      ) : filteredSessions.length === 0 ? (
        <EmptyState
          title="No chat history found"
          description={
            searchQuery
              ? 'No sessions match your search query.'
              : 'Start an AI session to ask questions across your uploaded documents.'
          }
          actionLabel="Start AI Session"
          onAction={() => navigate('/chat')}
        />
      ) : (
        <Card className="border-[#E5E7EB] dark:border-[#333333] bg-white dark:bg-[#242424] rounded-xl shadow-none divide-y divide-[#E5E7EB] dark:divide-[#333333]">
          {filteredSessions.map((session) => (
            <div
              key={session.session_id}
              className="p-4 flex items-center justify-between gap-4 hover:bg-[#F8FAFC] dark:hover:bg-[#242424] transition-colors"
            >
              <button
                type="button"
                onClick={() => navigate(`/chat?session_id=${session.session_id}`)}
                className="flex items-center gap-3 flex-1 min-w-0 text-left"
              >
                <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] dark:bg-[#172B45] flex items-center justify-center shrink-0">
                  <MessageSquare className="w-4 h-4 text-[#3B82F6]" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#171717] dark:text-[#F5F5F5] truncate">
                    {session.displayTitle}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-[#B3B3B3] mt-0.5">
                    {session.messages} messages · {session.created_at || 'Recent'}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate(`/chat?session_id=${session.session_id}`)}
                  className="h-8 px-3 text-xs text-[#3B82F6] hover:bg-[#EFF6FF] dark:hover:bg-[#3B82F6]/15"
                >
                  Open
                  <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => deleteSessionMutation.mutate(session.session_id)}
                  className="h-8 w-8 text-[#64748B] dark:text-[#B3B3B3] hover:text-red-600"
                  title="Delete Session"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}

      {confirmClearAll && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl border border-[#E5E7EB] dark:border-[#333333] bg-white dark:bg-[#242424] p-5 space-y-4">
            <div className="flex items-center gap-2.5 text-red-600">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-semibold">Remove All Chats?</h3>
            </div>
            <p className="text-xs text-[#64748B]">
              This will permanently delete all conversation history from your workspace.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setConfirmClearAll(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={deleteAllMutation.isPending}
                onClick={async () => {
                  await deleteAllMutation.mutateAsync()
                  toast.success('History Cleared', 'All chat sessions deleted.')
                  setConfirmClearAll(false)
                }}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                {deleteAllMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Delete All'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
