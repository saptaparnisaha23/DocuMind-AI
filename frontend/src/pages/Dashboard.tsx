import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  UploadCloud,
  Library,
  GitCompare,
  FolderKanban,
  FileText,
  BookOpen,
  Layers,
  HardDrive,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
  MessageSquare,
  Eye,
} from 'lucide-react'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useDocumentsList, useUploadDocuments } from '@/api/documents'
import { useChatSessions } from '@/api/chat'
import { DocumentViewer } from '@/components/viewer/DocumentViewer'
import { useToast } from '@/components/ui/toast'

const SUPPORTED_EXTS = new Set(['.pdf', '.docx', '.pptx', '.txt', '.md'])

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export default function Dashboard() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const { data: docsData, isLoading: docsLoading, refetch: refetchDocs } = useDocumentsList()
  const { data: chatsData } = useChatSessions()
  const uploadMutation = useUploadDocuments()

  const [isDragOver, setIsDragOver] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadStatus, setUploadStatus] = useState<{
    state: 'idle' | 'uploading' | 'success' | 'error'
    message: string
  }>({ state: 'idle', message: '' })
  const [previewFilename, setPreviewFilename] = useState<string | null>(null)

  const stats = docsData?.stats ?? {
    files: docsData?.count ?? 0,
    pages: 0,
    chunks: 0,
    storage_bytes: 0,
    storage_mb: 0,
  }

  const recentDocs = (docsData?.items && docsData.items.length > 0
    ? docsData.items
    : (docsData?.documents || []).map((name) => ({
        filename: name,
        extension: name.split('.').pop()?.toUpperCase() || 'DOC',
        pages: 1,
        chunks: 0,
        file_size: 0,
        indexing_status: 'completed',
        uploaded_at: '',
      }))
  ).slice(0, 5)

  const recentChats = (chatsData?.chats || []).slice(0, 4)

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    const files = Array.from(fileList)
    const invalid = files.filter((f) => {
      const dot = f.name.lastIndexOf('.')
      const ext = dot >= 0 ? f.name.slice(dot).toLowerCase() : ''
      return !SUPPORTED_EXTS.has(ext)
    })
    if (invalid.length > 0) {
      setUploadStatus({
        state: 'error',
        message: `Unsupported format: ${invalid.map((f) => f.name).join(', ')}. Supported: PDF, DOCX, PPTX, TXT, MD.`,
      })
      return
    }

    setUploadProgress(5)
    setUploadStatus({
      state: 'uploading',
      message: `Uploading & indexing ${files.length} file${files.length > 1 ? 's' : ''}...`,
    })

    try {
      const res = await uploadMutation.mutateAsync({
        files,
        onProgress: (pct) => setUploadProgress(pct),
      })
      setUploadProgress(100)
      setUploadStatus({
        state: 'success',
        message: res.message || `${files.length} document(s) indexed successfully.`,
      })
      toast.success('Documents Indexed', res.message || `${files.length} file(s) added to Knowledge Library.`)
      refetchDocs()
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } }; message?: string })?.response?.data?.detail ||
        (err as { message?: string })?.message ||
        'Upload failed.'
      setUploadStatus({ state: 'error', message: msg })
      toast.error('Upload Failed', msg)
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const quickShortcuts = [
    {
      title: 'Upload Documents',
      description: 'Ingest PDF, DOCX, PPTX, TXT or MD files',
      icon: UploadCloud,
      onClick: () => fileInputRef.current?.click(),
    },
    {
      title: 'Knowledge Library',
      description: 'Browse, filter, and inspect indexed files',
      icon: Library,
      onClick: () => navigate('/documents'),
    },
    {
      title: 'Analyze & Compare',
      description: 'Cross-check claims across multiple sources',
      icon: GitCompare,
      onClick: () => navigate('/compare'),
    },
    {
      title: 'Workspaces',
      description: 'Organize documents into focused collections',
      icon: FolderKanban,
      onClick: () => navigate('/collections'),
    },
  ]

  const overviewMetrics = [
    { label: 'Files Indexed', value: docsLoading ? '—' : String(stats.files), icon: FileText },
    { label: 'Total Pages', value: docsLoading ? '—' : String(stats.pages), icon: BookOpen },
    { label: 'Total Chunks', value: docsLoading ? '—' : String(stats.chunks), icon: Layers },
    {
      label: 'Storage Used',
      value: docsLoading ? '—' : formatBytes(stats.storage_bytes),
      icon: HardDrive,
    },
  ]

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {previewFilename && (
        <DocumentViewer
          filename={previewFilename}
          onClose={() => setPreviewFilename(null)}
        />
      )}

      {/* 1. Compact Welcome Section */}
      <section className="rounded-xl border border-[#E5E7EB] dark:border-[#333333] bg-white dark:bg-[#242424] px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-block w-5 h-1 rounded-full bg-[#F5C451]" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Document Intelligence
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
            Your documents. Better understood.
          </h2>
          <p className="text-sm text-[#64748B]">
            Upload, organize, compare and explore your documents with grounded AI.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            onClick={() => navigate('/chat')}
            className="h-9 px-4 text-xs font-medium bg-[#171717] hover:bg-[#262626] dark:bg-white dark:hover:bg-[#E2E8F0] text-white dark:text-[#171717] rounded-lg"
          >
            Start AI Session
            <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
          </Button>
        </div>
      </section>

      {/* 2. Quick Access Section */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {quickShortcuts.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.title}
              type="button"
              onClick={item.onClick}
              className="text-left rounded-xl border border-[#E5E7EB] dark:border-[#333333] bg-white dark:bg-[#242424] p-4 hover:border-[#3B82F6] transition-colors group"
            >
              <div className="flex items-center justify-between mb-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] dark:bg-[#172B45] flex items-center justify-center">
                  <Icon className="w-4 h-4 text-[#3B82F6]" />
                </div>
                <ArrowRight className="w-4 h-4 text-[#64748B] dark:text-[#B3B3B3] group-hover:text-[#3B82F6] group-hover:translate-x-0.5 transition-all" />
              </div>
              <h3 className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">{item.title}</h3>
              <p className="text-xs text-[#64748B] dark:text-[#B3B3B3] mt-0.5 line-clamp-1">{item.description}</p>
            </button>
          )
        })}
      </section>

      {/* 3. Workspace Overview (Real Backend Metrics) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">Workspace Overview</h3>
          <Link to="/documents" className="text-xs font-medium text-[#3B82F6] hover:underline">
            View Library
          </Link>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {overviewMetrics.map((m) => {
            const Icon = m.icon
            return (
              <Card key={m.label} className="border-[#E5E7EB] dark:border-[#333333] bg-white dark:bg-[#242424] rounded-xl shadow-none">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-[#64748B]">{m.label}</p>
                    <p className="text-xl font-bold text-[#171717] dark:text-[#F5F5F5] mt-1 tabular-nums">
                      {m.value}
                    </p>
                  </div>
                  <div className="w-9 h-9 rounded-lg bg-[#F8FAFC] dark:bg-[#242424] border border-[#E5E7EB] dark:border-[#333333] flex items-center justify-center">
                    <Icon className="w-4 h-4 text-[#3B82F6]" />
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </section>

      {/* 4. Upload Section & Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upload Card */}
        <Card className="lg:col-span-6 border-[#E5E7EB] dark:border-[#333333] bg-white dark:bg-[#242424] rounded-xl shadow-none flex flex-col">
          <CardHeader className="p-5 pb-3">
            <CardTitle className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">
              Upload & Index Documents
            </CardTitle>
            <CardDescription className="text-xs text-[#64748B]">
              Supported formats: PDF, DOCX, PPTX, TXT, and MD
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 pt-0 flex-1 flex flex-col justify-between space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.pptx,.txt,.md"
              className="hidden"
              onChange={(e) => handleFilesSelected(e.target.files)}
            />

            <div
              onDragOver={(e) => {
                e.preventDefault()
                setIsDragOver(true)
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setIsDragOver(false)
                handleFilesSelected(e.dataTransfer.files)
              }}
              className={cn(
                'flex-1 min-h-[190px] rounded-xl border border-dashed p-6 flex flex-col items-center justify-center text-center transition-colors',
                isDragOver
                  ? 'border-[#3B82F6] bg-[#EFF6FF]/60 dark:bg-[#172B45]'
                  : 'border-[#E5E7EB] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#171717]'
              )}
            >
              <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] dark:bg-[#172B45] flex items-center justify-center mb-3 relative">
                <UploadCloud className="w-5 h-5 text-[#3B82F6]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#F5C451] absolute -top-0.5 -right-0.5" />
              </div>
              <p className="text-sm font-medium text-[#171717] dark:text-[#F5F5F5]">
                Drag & drop files here
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#B3B3B3] mt-1 mb-4">
                Text extraction, chunking, and hybrid indexing run automatically
              </p>
              <Button
                type="button"
                disabled={uploadMutation.isPending}
                onClick={() => fileInputRef.current?.click()}
                className="h-9 px-4 text-xs font-medium bg-[#171717] hover:bg-[#262626] dark:bg-white dark:hover:bg-[#E2E8F0] text-white dark:text-[#171717] rounded-lg"
              >
                {uploadMutation.isPending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Indexing...
                  </>
                ) : (
                  'Browse Files'
                )}
              </Button>
            </div>

            {uploadStatus.state !== 'idle' && (
              <div
                className={cn(
                  'rounded-lg border px-3.5 py-2.5 text-xs space-y-1.5',
                  uploadStatus.state === 'uploading' &&
                    'border-[#3B82F6]/30 bg-[#EFF6FF]/60 dark:bg-[#172B45] text-[#171717] dark:text-[#F5F5F5]',
                  uploadStatus.state === 'success' &&
                    'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300',
                  uploadStatus.state === 'error' &&
                    'border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                )}
              >
                <div className="flex items-center gap-2">
                  {uploadStatus.state === 'uploading' && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#3B82F6] shrink-0" />}
                  {uploadStatus.state === 'success' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                  {uploadStatus.state === 'error' && <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
                  <span className="font-medium">{uploadStatus.message}</span>
                </div>
                {uploadStatus.state === 'uploading' && (
                  <div className="w-full h-1.5 rounded-full bg-white/80 dark:bg-black/30 overflow-hidden">
                    <div
                      className="h-full bg-[#3B82F6] transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Activity (Real Documents & Chat Sessions) */}
        <Card className="lg:col-span-6 border-[#E5E7EB] dark:border-[#333333] bg-white dark:bg-[#242424] rounded-xl shadow-none flex flex-col">
          <CardHeader className="p-5 pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">
                Recent Activity
              </CardTitle>
              <CardDescription className="text-xs text-[#64748B]">
                Recently indexed files and active Q&A sessions
              </CardDescription>
            </div>
            <Link to="/history" className="text-xs font-medium text-[#3B82F6] hover:underline">
              View All
            </Link>
          </CardHeader>
          <CardContent className="p-5 pt-0 flex-1 space-y-4">
            {/* Recent Documents */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Indexed Documents
              </p>
              {recentDocs.length === 0 ? (
                <div className="rounded-lg border border-[#E5E7EB] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#171717] p-4 text-xs text-[#64748B]">
                  No documents uploaded yet. Drop a file on the left to begin.
                </div>
              ) : (
                <div className="divide-y divide-[#E5E7EB] dark:divide-[#333333] rounded-lg border border-[#E5E7EB] dark:border-[#333333]">
                  {recentDocs.map((doc) => (
                    <div
                      key={doc.filename}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] dark:hover:bg-[#242424] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#EFF6FF] dark:bg-[#172B45] text-[#3B82F6] shrink-0">
                          {doc.extension}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#171717] dark:text-[#F5F5F5] truncate">
                            {doc.filename}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {doc.pages} {doc.pages === 1 ? 'page' : 'pages'} · {doc.chunks} chunks
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setPreviewFilename(doc.filename)}
                        className="h-7 w-7 text-[#64748B] dark:text-[#B3B3B3] hover:text-[#3B82F6] shrink-0"
                        title="Preview Document"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Chat Sessions */}
            {recentChats.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Recent AI Sessions
                </p>
                <div className="divide-y divide-[#E5E7EB] dark:divide-[#333333] rounded-lg border border-[#E5E7EB] dark:border-[#333333]">
                  {recentChats.map((chat) => (
                    <button
                      key={chat.session_id}
                      type="button"
                      onClick={() => navigate(`/chat?session_id=${chat.session_id}`)}
                      className="w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] dark:hover:bg-[#242424] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MessageSquare className="w-3.5 h-3.5 text-[#3B82F6] shrink-0" />
                        <span className="text-xs font-medium text-[#171717] dark:text-[#F5F5F5] truncate">
                          {chat.title || chat.session_id}
                        </span>
                      </div>
                      <span className="text-[11px] text-[#64748B] dark:text-[#B3B3B3] shrink-0">
                        {chat.messages} msgs
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
