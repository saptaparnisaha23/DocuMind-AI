import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Settings as SettingsIcon,
  Sliders,
  Palette,
  Cpu,
  ShieldCheck,
  HardDrive,
  Info,
  Sun,
  Moon,
  Monitor,
  Save,
  Trash2,
  AlertTriangle,
  Loader2,
  CheckCircle2,
} from 'lucide-react'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useTheme } from '@/components/providers/ThemeProvider'
import { useToast } from '@/components/ui/toast'
import { useRagConfig, useUpdateRagConfig } from '@/api/settings'
import { useDocumentsList, useDeleteAllDocuments } from '@/api/documents'
import { useDeleteAllChatSessions } from '@/api/chat'

type SettingsTab = 'general' | 'appearance' | 'retrieval' | 'security' | 'storage' | 'about'

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export default function Settings() {
  const navigate = useNavigate()
  const { theme, setTheme } = useTheme()
  const { toast } = useToast()

  const [activeTab, setActiveTab] = useState<SettingsTab>('general')

  // General preferences (persisted in localStorage)
  const [defaultView, setDefaultView] = useState<string>(() => {
    return localStorage.getItem('documind_default_view') || '/'
  })

  // RAG Configuration (backed by /rag-config)
  const { data: ragData, isLoading: ragLoading } = useRagConfig()
  const updateRagMutation = useUpdateRagConfig()
  const [chunkSize, setChunkSize] = useState(1000)
  const [chunkOverlap, setChunkOverlap] = useState(150)
  const [topK, setTopK] = useState(6)
  const [maxTotalChunks, setMaxTotalChunks] = useState(10)
  const [useCrossEncoder, setUseCrossEncoder] = useState(false)

  useEffect(() => {
    if (ragData?.config) {
      setChunkSize(ragData.config.chunk_size)
      setChunkOverlap(ragData.config.chunk_overlap)
      setTopK(ragData.config.default_top_k)
      setMaxTotalChunks(ragData.config.max_total_chunks)
      setUseCrossEncoder(ragData.config.use_cross_encoder)
    }
  }, [ragData])

  // Storage & Data Management
  const { data: docsData } = useDocumentsList()
  const deleteAllDocsMutation = useDeleteAllDocuments()
  const deleteAllChatsMutation = useDeleteAllChatSessions()
  const [confirmAction, setConfirmAction] = useState<'chats' | 'docs' | null>(null)

  const stats = docsData?.stats ?? {
    files: docsData?.count ?? 0,
    pages: 0,
    chunks: 0,
    storage_bytes: 0,
    storage_mb: 0,
  }

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'general', label: 'General', icon: Sliders },
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'retrieval', label: 'AI & Retrieval', icon: Cpu },
    { id: 'security', label: 'Security & Privacy', icon: ShieldCheck },
    { id: 'storage', label: 'Storage & Data', icon: HardDrive },
    { id: 'about', label: 'About', icon: Info },
  ]

  const handleSaveGeneral = () => {
    localStorage.setItem('documind_default_view', defaultView)
    toast.success('Preferences Saved', 'General workspace preferences have been updated.')
  }

  const handleSaveRagConfig = async () => {
    try {
      await updateRagMutation.mutateAsync({
        chunk_size: chunkSize,
        chunk_overlap: chunkOverlap,
        default_top_k: topK,
        max_total_chunks: maxTotalChunks,
        use_cross_encoder: useCrossEncoder,
      })
      toast.success('AI & Retrieval Updated', 'Backend RAG pipeline settings saved.')
    } catch {
      toast.error('Save Failed', 'Could not update backend RAG settings.')
    }
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E7EB] dark:border-[#383838] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] dark:bg-[#172B45] flex items-center justify-center">
              <SettingsIcon className="w-4 h-4 text-[#3B82F6]" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
              Settings
            </h1>
          </div>
          <p className="text-xs text-[#64748B]">
            Manage appearance, AI retrieval parameters, privacy controls, and workspace storage.
          </p>
        </div>
      </div>

      {/* Layout: Left Tab Rail + Right Active Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Compact Settings Sidebar */}
        <Card className="lg:col-span-3 border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] p-2 h-fit rounded-xl shadow-none">
          <nav className="flex lg:flex-col gap-1 overflow-x-auto">
            {tabs.map((tab) => {
              const Icon = tab.icon
              const active = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap text-left',
                    active
                      ? 'bg-[#EFF6FF] dark:bg-[#172B45] text-[#171717] dark:text-[#F5F5F5] font-semibold'
                      : 'text-[#64748B] dark:text-[#C0C0C0] hover:bg-[#F8FAFC] dark:hover:bg-[#242424] hover:text-[#171717] dark:hover:text-[#F8FAFC]'
                  )}
                >
                  <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-[#3B82F6]' : 'text-[#64748B]')} />
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </nav>
        </Card>

        {/* Active Panel */}
        <div className="lg:col-span-9 space-y-5">
          {/* A. General */}
          {activeTab === 'general' && (
            <Card className="border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] rounded-xl shadow-none">
              <CardHeader className="p-5 pb-3">
                <CardTitle className="text-base font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  General Preferences
                </CardTitle>
                <CardDescription className="text-xs text-[#64748B]">
                  Configure default navigation and workspace behavior.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 pt-0 space-y-4">
                <div className="space-y-1.5 max-w-sm">
                  <label className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                    Default Workspace View
                  </label>
                  <select
                    value={defaultView}
                    onChange={(e) => setDefaultView(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#E5E7EB] dark:border-[#383838] bg-[#F8FAFC] dark:bg-[#242424] text-xs text-[#171717] dark:text-[#F5F5F5]"
                  >
                    <option value="/">Dashboard</option>
                    <option value="/chat">AI Chats</option>
                    <option value="/documents">Knowledge Library</option>
                    <option value="/collections">Workspaces</option>
                  </select>
                  <p className="text-[11px] text-[#64748B]">
                    Choose which section opens first when launching DocuMind AI.
                  </p>
                </div>

                <Button
                  onClick={handleSaveGeneral}
                  className="h-9 px-4 text-xs font-medium bg-[#171717] hover:bg-[#262626] dark:bg-white dark:hover:bg-[#E2E8F0] text-white dark:text-[#171717] rounded-lg"
                >
                  <Save className="w-3.5 h-3.5 mr-1.5" />
                  Save Preferences
                </Button>
              </CardContent>
            </Card>
          )}

          {/* B. Appearance */}
          {activeTab === 'appearance' && (
            <Card className="border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] rounded-xl shadow-none">
              <CardHeader className="p-5 pb-3">
                <CardTitle className="text-base font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Appearance
                </CardTitle>
                <CardDescription className="text-xs text-[#64748B]">
                  Choose between Light mode, Dark mode, or follow your operating system theme.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 pt-0">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { id: 'light' as const, label: 'Light Mode', desc: 'Clean white & soft blue workspace', icon: Sun },
                    { id: 'dark' as const, label: 'Dark Mode', desc: 'Low-glare charcoal interface', icon: Moon },
                    { id: 'system' as const, label: 'System Theme', desc: 'Matches OS appearance automatically', icon: Monitor },
                  ].map((opt) => {
                    const Icon = opt.icon
                    const selected = theme === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setTheme(opt.id)
                          toast.success('Theme Updated', `Switched to ${opt.label}.`)
                        }}
                        className={cn(
                          'text-left p-4 rounded-xl border transition-colors space-y-2',
                          selected
                            ? 'border-[#3B82F6] bg-[#EFF6FF]/60 dark:bg-[#172B45]'
                            : 'border-[#E5E7EB] dark:border-[#383838] bg-[#F8FAFC] dark:bg-[#171717] hover:border-[#3B82F6]/50'
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <Icon className={cn('w-4 h-4', selected ? 'text-[#3B82F6]' : 'text-[#64748B]')} />
                          {selected && <CheckCircle2 className="w-4 h-4 text-[#3B82F6]" />}
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">{opt.label}</p>
                          <p className="text-[11px] text-[#64748B] dark:text-[#C0C0C0] mt-0.5">{opt.desc}</p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* C. AI & Retrieval Settings */}
          {activeTab === 'retrieval' && (
            <Card className="border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] rounded-xl shadow-none">
              <CardHeader className="p-5 pb-3">
                <CardTitle className="text-base font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  AI & Retrieval Settings
                </CardTitle>
                <CardDescription className="text-xs text-[#64748B]">
                  Configure live backend chunking, hybrid retrieval, reranking, and LLM context budget.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 pt-0 space-y-5">
                {/* 3-Stage Pipeline Clarification */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#171717] border border-[#E5E7EB] dark:border-[#383838] text-xs">
                  <div>
                    <span className="font-semibold text-[#3B82F6]">1. Initial Candidates</span>
                    <p className="text-[11px] text-[#64748B] dark:text-[#C0C0C0] mt-0.5">
                      Top-{topK} chunks per query fetched via Dense + BM25 + RRF (k={ragData?.config?.rrf_k ?? 60}).
                    </p>
                  </div>
                  <div>
                    <span className="font-semibold text-[#3B82F6]">2. Reranked Candidates</span>
                    <p className="text-[11px] text-[#64748B] dark:text-[#C0C0C0] mt-0.5">
                      {useCrossEncoder ? 'Cross-Encoder + Hybrid fallback' : 'Multi-signal hybrid reranker'} orders best evidence.
                    </p>
                  </div>
                  <div>
                    <span className="font-semibold text-[#3B82F6]">3. Final LLM Context</span>
                    <p className="text-[11px] text-[#64748B] dark:text-[#C0C0C0] mt-0.5">
                      Up to {maxTotalChunks} highest-scoring chunks passed to Gemini for synthesis.
                    </p>
                  </div>
                </div>

                {ragLoading ? (
                  <div className="py-6 flex items-center gap-2 text-xs text-[#64748B]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#3B82F6]" />
                    <span>Loading backend RAG configuration...</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                        Chunk Size (characters)
                      </label>
                      <Input
                        type="number"
                        min={300}
                        max={3000}
                        value={chunkSize}
                        onChange={(e) => setChunkSize(Number(e.target.value))}
                        className="h-9 text-xs bg-[#F8FAFC] dark:bg-[#242424] border-[#E5E7EB] dark:border-[#383838]"
                      />
                      <p className="text-[11px] text-[#64748B]">
                        Controls how much text is stored in each document chunk (applies to new uploads).
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                        Chunk Overlap (characters)
                      </label>
                      <Input
                        type="number"
                        min={0}
                        max={1000}
                        value={chunkOverlap}
                        onChange={(e) => setChunkOverlap(Number(e.target.value))}
                        className="h-9 text-xs bg-[#F8FAFC] dark:bg-[#242424] border-[#E5E7EB] dark:border-[#383838]"
                      />
                      <p className="text-[11px] text-[#64748B]">
                        Controls how much text is shared between consecutive chunks to preserve continuity.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                        Retrieval Top-K
                      </label>
                      <Input
                        type="number"
                        min={2}
                        max={20}
                        value={topK}
                        onChange={(e) => setTopK(Number(e.target.value))}
                        className="h-9 text-xs bg-[#F8FAFC] dark:bg-[#242424] border-[#E5E7EB] dark:border-[#383838]"
                      />
                      <p className="text-[11px] text-[#64748B]">
                        Number of candidate chunks initially retrieved for a question.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                        Final Context Chunks (Top-N)
                      </label>
                      <Input
                        type="number"
                        min={2}
                        max={25}
                        value={maxTotalChunks}
                        onChange={(e) => setMaxTotalChunks(Number(e.target.value))}
                        className="h-9 text-xs bg-[#F8FAFC] dark:bg-[#242424] border-[#E5E7EB] dark:border-[#383838]"
                      />
                      <p className="text-[11px] text-[#64748B]">
                        Maximum number of reranked chunks passed into the LLM prompt.
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-[#E5E7EB] dark:border-[#383838] bg-[#F8FAFC] dark:bg-[#171717]">
                  <div>
                    <p className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                      Cross-Encoder Reranker
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      Reorders retrieved chunks to prioritize the most relevant evidence (falls back safely to hybrid reranking if unavailable).
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={useCrossEncoder}
                    onClick={() => setUseCrossEncoder((prev) => !prev)}
                    className={cn(
                      'w-10 h-5 rounded-full transition-colors p-0.5 shrink-0',
                      useCrossEncoder ? 'bg-[#3B82F6]' : 'bg-[#CBD5E1] dark:bg-[#333333]'
                    )}
                  >
                    <span
                      className={cn(
                        'block w-4 h-4 rounded-full bg-white transition-transform',
                        useCrossEncoder ? 'translate-x-5' : 'translate-x-0'
                      )}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-[11px] text-[#64748B]">
                    Retrieval Method: <strong className="text-[#171717] dark:text-[#F5F5F5]">{ragData?.config?.retrieval_method || 'Hybrid (Dense Vector + Okapi BM25 + RRF)'}</strong>
                  </span>
                  <Button
                    onClick={handleSaveRagConfig}
                    disabled={updateRagMutation.isPending}
                    className="h-9 px-4 text-xs font-medium bg-[#171717] hover:bg-[#262626] dark:bg-white dark:hover:bg-[#E2E8F0] text-white dark:text-[#171717] rounded-lg"
                  >
                    {updateRagMutation.isPending ? (
                      <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5 mr-1.5" />
                    )}
                    Save Retrieval Settings
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* D. Security & Privacy */}
          {activeTab === 'security' && (
            <Card className="border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] rounded-xl shadow-none">
              <CardHeader className="p-5 pb-3">
                <CardTitle className="text-base font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Security & Privacy
                </CardTitle>
                <CardDescription className="text-xs text-[#64748B]">
                  Defense-in-depth protections and session data controls.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 pt-0 space-y-4 text-xs">
                <div className="rounded-xl border border-[#E5E7EB] dark:border-[#383838] bg-[#F8FAFC] dark:bg-[#171717] p-4 space-y-2">
                  <p className="font-semibold text-[#171717] dark:text-[#F5F5F5]">Document Privacy & Isolation</p>
                  <p className="text-[#64748B] dark:text-[#C0C0C0] leading-relaxed">
                    Uploaded documents are scoped to your workspace identity, sanitized against embedded prompt-injection delimiters, and validated to prevent secret or unauthorized link leakage. API keys and server credentials are never exposed to the client.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-[#E5E7EB] dark:border-[#383838]">
                  <div>
                    <p className="font-semibold text-[#171717] dark:text-[#F5F5F5]">Clear Conversation History</p>
                    <p className="text-[#64748B] dark:text-[#C0C0C0] mt-0.5">
                      Permanently remove all saved AI chat sessions from your workspace.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmAction('chats')}
                    className="border-red-200 dark:border-red-900/50 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                    Clear All Chats
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* E. Storage & Data Management */}
          {activeTab === 'storage' && (
            <Card className="border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] rounded-xl shadow-none">
              <CardHeader className="p-5 pb-3">
                <CardTitle className="text-base font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Storage & Data Management
                </CardTitle>
                <CardDescription className="text-xs text-[#64748B]">
                  Monitor indexed document footprint and manage stored knowledge files.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 pt-0 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl border border-[#E5E7EB] dark:border-[#383838] bg-[#F8FAFC] dark:bg-[#171717]">
                    <p className="text-[11px] text-[#64748B]">Files Indexed</p>
                    <p className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5] mt-0.5">{stats.files}</p>
                  </div>
                  <div className="p-3.5 rounded-xl border border-[#E5E7EB] dark:border-[#383838] bg-[#F8FAFC] dark:bg-[#171717]">
                    <p className="text-[11px] text-[#64748B]">Total Pages</p>
                    <p className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5] mt-0.5">{stats.pages}</p>
                  </div>
                  <div className="p-3.5 rounded-xl border border-[#E5E7EB] dark:border-[#383838] bg-[#F8FAFC] dark:bg-[#171717]">
                    <p className="text-[11px] text-[#64748B]">Total Chunks</p>
                    <p className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5] mt-0.5">{stats.chunks}</p>
                  </div>
                  <div className="p-3.5 rounded-xl border border-[#E5E7EB] dark:border-[#383838] bg-[#F8FAFC] dark:bg-[#171717]">
                    <p className="text-[11px] text-[#64748B]">Storage Used</p>
                    <p className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5] mt-0.5">
                      {formatBytes(stats.storage_bytes)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-[#E5E7EB] dark:border-[#383838]">
                  <div>
                    <p className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                      Manage Knowledge Library
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#C0C0C0] mt-0.5">
                      Inspect individual files or remove all indexed documents and vector embeddings.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate('/documents')}
                      className="rounded-lg text-xs"
                    >
                      Open Library
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmAction('docs')}
                      disabled={stats.files === 0}
                      className="border-red-200 dark:border-red-900/50 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg text-xs"
                    >
                      <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                      Delete All Documents
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* F. About */}
          {activeTab === 'about' && (
            <Card className="border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] rounded-xl shadow-none">
              <CardHeader className="p-5 pb-3">
                <CardTitle className="text-base font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  About DocuMind AI
                </CardTitle>
                <CardDescription className="text-xs text-[#64748B]">
                  Citation-first document intelligence platform.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 pt-0 space-y-3 text-xs">
                <div className="flex justify-between py-2 border-b border-[#E5E7EB] dark:border-[#383838]">
                  <span className="text-[#64748B]">Application</span>
                  <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">DocuMind AI</span>
                </div>
                <div className="flex justify-between py-2 border-b border-[#E5E7EB] dark:border-[#383838]">
                  <span className="text-[#64748B]">Version</span>
                  <span className="font-mono text-[#171717] dark:text-[#F5F5F5]">1.0.0</span>
                </div>
                <div className="flex justify-between py-2 border-b border-[#E5E7EB] dark:border-[#383838]">
                  <span className="text-[#64748B]">Supported Formats</span>
                  <span className="text-[#171717] dark:text-[#F5F5F5]">PDF, DOCX, PPTX, TXT, MD</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[#64748B]">Retrieval Engine</span>
                  <span className="text-[#171717] dark:text-[#F5F5F5]">Hybrid Dense + BM25 + RRF + Multi-Hop</span>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Confirmation Dialog */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl border border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] p-5 space-y-4">
            <div className="flex items-center gap-2.5 text-red-600">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-semibold">
                {confirmAction === 'chats' ? 'Clear All Chat History?' : 'Delete All Documents?'}
              </h3>
            </div>
            <p className="text-xs text-[#64748B]">
              {confirmAction === 'chats'
                ? 'All saved conversations will be permanently deleted.'
                : 'All uploaded documents and vector embeddings will be permanently deleted.'}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setConfirmAction(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={deleteAllChatsMutation.isPending || deleteAllDocsMutation.isPending}
                onClick={async () => {
                  if (confirmAction === 'chats') {
                    await deleteAllChatsMutation.mutateAsync()
                    toast.success('History Cleared', 'All chat sessions deleted.')
                  } else {
                    await deleteAllDocsMutation.mutateAsync()
                    toast.success('Documents Deleted', 'All documents removed.')
                  }
                  setConfirmAction(null)
                }}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                Confirm Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
