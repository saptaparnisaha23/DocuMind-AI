import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Library,
  Search,
  Plus,
  LayoutGrid,
  List,
  Eye,
  Trash2,
  X,
  ArrowUpDown,
  RefreshCw,
  AlertTriangle,
  Loader2,
  MessageSquare,
  Info,
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SkeletonLoader } from '@/components/ui/skeleton-loader'
import { ApiErrorState } from '@/components/ui/api-error-state'
import { EmptyState } from '@/components/ui/empty-state'
import { useToast } from '@/components/ui/toast'
import { useDocumentsList, useDeleteDocument, useDeleteAllDocuments } from '@/api/documents'
import { DocumentViewer } from '@/components/viewer/DocumentViewer'
import { UploadModal } from '@/components/documents/UploadModal'
import { cn } from '@/lib/utils'

export interface DocumentItem {
  id: string
  filename: string
  type: 'PDF' | 'DOCX' | 'PPTX' | 'TXT' | 'Markdown'
  pages: number
  size: string
  sizeBytes: number
  uploadDate: string
  createdAt: number
  chunks: number
  status: string
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatDate(raw: string): string {
  if (!raw) return 'Active'
  const dt = new Date(raw.replace(' ', 'T') + (raw.includes('T') ? '' : 'Z'))
  if (Number.isNaN(dt.getTime())) return raw
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function Documents() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { toast } = useToast()
  const { data, isLoading, isError, error, refetch, isFetching } = useDocumentsList()
  const deleteMutation = useDeleteDocument()
  const deleteAllMutation = useDeleteAllDocuments()

  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '')
  const [selectedFilter, setSelectedFilter] = useState<string>('All')
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'name' | 'size'>('newest')

  const [selectedDocDetails, setSelectedDocDetails] = useState<DocumentItem | null>(null)
  const [deletingDoc, setDeletingDoc] = useState<DocumentItem | null>(null)
  const [confirmDeleteAllDocs, setConfirmDeleteAllDocs] = useState(false)
  const [previewDocFilename, setPreviewDocFilename] = useState<string | null>(null)
  const [isUploadOpen, setIsUploadOpen] = useState(false)

  useEffect(() => {
    const q = searchParams.get('q')
    if (q !== null) setSearchQuery(q)
  }, [searchParams])

  const filterTabs = ['All', 'PDF', 'DOCX', 'PPTX', 'TXT', 'Markdown']

  const backendDocuments: DocumentItem[] = useMemo(() => {
    const rawItems =
      data?.items && data.items.length > 0
        ? data.items
        : (data?.documents || []).map((filename) => ({
            filename,
            extension: filename.split('.').pop()?.toUpperCase() || 'PDF',
            pages: 1,
            chunks: 0,
            file_size: 0,
            indexing_status: 'completed',
            uploaded_at: '',
          }))

    return rawItems.map((item) => {
      const ext = (item.extension || item.filename.split('.').pop() || '').toLowerCase()
      let type: DocumentItem['type'] = 'PDF'
      if (ext === 'docx') type = 'DOCX'
      else if (ext === 'pptx') type = 'PPTX'
      else if (ext === 'md' || ext === 'markdown') type = 'Markdown'
      else if (ext === 'txt') type = 'TXT'

      const ts = item.uploaded_at
        ? new Date(item.uploaded_at.replace(' ', 'T') + (item.uploaded_at.includes('T') ? '' : 'Z')).getTime()
        : 0

      return {
        id: item.filename,
        filename: item.filename,
        type,
        pages: item.pages || 1,
        size: formatBytes(item.file_size),
        sizeBytes: item.file_size || 0,
        uploadDate: formatDate(item.uploaded_at),
        createdAt: Number.isNaN(ts) ? 0 : ts,
        chunks: item.chunks ?? 0,
        status: item.indexing_status === 'completed' ? 'Indexed' : item.indexing_status || 'Indexed',
      }
    })
  }, [data])

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return backendDocuments
      .filter((doc) => {
        const matchesFilter = selectedFilter === 'All' || doc.type === selectedFilter
        const matchesSearch = !q || doc.filename.toLowerCase().includes(q)
        return matchesFilter && matchesSearch
      })
      .sort((a, b) => {
        if (sortBy === 'newest') return b.createdAt - a.createdAt
        if (sortBy === 'oldest') return a.createdAt - b.createdAt
        if (sortBy === 'name') return a.filename.localeCompare(b.filename)
        if (sortBy === 'size') return b.sizeBytes - a.sizeBytes
        return 0
      })
  }, [backendDocuments, selectedFilter, searchQuery, sortBy])

  const confirmDeleteSingle = async () => {
    if (!deletingDoc) return
    try {
      await deleteMutation.mutateAsync(deletingDoc.filename)
      toast.success('Document Deleted', `"${deletingDoc.filename}" was removed from the Knowledge Library.`)
      setDeletingDoc(null)
    } catch (err: unknown) {
      toast.error('Delete Failed', (err as { message?: string })?.message || 'Could not delete document.')
    }
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <UploadModal isOpen={isUploadOpen} onClose={() => setIsUploadOpen(false)} />
      {previewDocFilename && (
        <DocumentViewer filename={previewDocFilename} onClose={() => setPreviewDocFilename(null)} />
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E7EB] dark:border-[#383838] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] dark:bg-[#172B45] flex items-center justify-center">
              <Library className="w-4 h-4 text-[#3B82F6]" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
              Knowledge Library
            </h1>
          </div>
          <p className="text-xs text-[#64748B]">
            Search, inspect, preview, and manage all uploaded documents in your workspace.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-9 px-3 text-xs border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] text-[#171717] dark:text-[#F5F5F5] rounded-lg"
          >
            <RefreshCw className={cn('w-3.5 h-3.5 mr-1.5', isFetching && 'animate-spin')} />
            Refresh
          </Button>
          {backendDocuments.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmDeleteAllDocs(true)}
              className="h-9 px-3 text-xs border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] text-[#64748B] dark:text-[#C0C0C0] hover:text-red-600 hover:border-red-300 rounded-lg"
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" />
              Remove All
            </Button>
          )}
          <Button
            onClick={() => setIsUploadOpen(true)}
            className="h-9 px-4 text-xs font-medium bg-[#171717] hover:bg-[#262626] dark:bg-white dark:hover:bg-[#E2E8F0] text-white dark:text-[#171717] rounded-lg"
          >
            <Plus className="w-3.5 h-3.5 mr-1.5" />
            Upload Documents
          </Button>
        </div>
      </div>

      {/* Controls: Search, Filter Tabs, Sort, View Toggle */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-[#242424] p-3 rounded-xl border border-[#E5E7EB] dark:border-[#383838]">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#C0C0C0] pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents by name..."
              className="pl-9 h-8 text-xs bg-[#F8FAFC] dark:bg-[#242424] border-[#E5E7EB] dark:border-[#383838] rounded-lg"
            />
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            {filterTabs.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setSelectedFilter(tab)}
                className={cn(
                  'px-2.5 py-1 rounded-md text-xs font-medium transition-colors',
                  selectedFilter === tab
                    ? 'bg-[#EFF6FF] dark:bg-[#172B45] text-[#3B82F6]'
                    : 'text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:hover:text-[#F8FAFC] hover:bg-[#F8FAFC] dark:hover:bg-[#242424]'
                )}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 border border-[#E5E7EB] dark:border-[#383838] rounded-lg px-2.5 h-8 bg-[#F8FAFC] dark:bg-[#242424]">
            <ArrowUpDown className="w-3.5 h-3.5 text-[#64748B]" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'name' | 'size')}
              aria-label="Sort documents"
              className="bg-transparent text-xs text-[#171717] dark:text-[#F5F5F5] focus:outline-none"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name">Name (A–Z)</option>
              <option value="size">File size</option>
            </select>
          </div>

          <div className="flex items-center border border-[#E5E7EB] dark:border-[#383838] rounded-lg p-0.5 bg-[#F8FAFC] dark:bg-[#242424]">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={cn(
                'p-1.5 rounded-md transition-colors',
                viewMode === 'list'
                  ? 'bg-white dark:bg-[#242424] text-[#3B82F6] shadow-2xs'
                  : 'text-[#64748B]'
              )}
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={cn(
                'p-1.5 rounded-md transition-colors',
                viewMode === 'grid'
                  ? 'bg-white dark:bg-[#242424] text-[#3B82F6] shadow-2xs'
                  : 'text-[#64748B]'
              )}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <SkeletonLoader />
      ) : isError ? (
        <ApiErrorState
          message={error?.message || 'Could not load documents.'}
          onRetry={() => refetch()}
        />
      ) : backendDocuments.length === 0 ? (
        <EmptyState
          title="No documents uploaded yet"
          description="Upload PDF, DOCX, PPTX, TXT, or Markdown files to build your Knowledge Library."
          actionLabel="Upload Documents"
          onAction={() => setIsUploadOpen(true)}
        />
      ) : filteredDocuments.length === 0 ? (
        <EmptyState
          title="No matching documents"
          description="Try clearing your search query or selecting a different file type filter."
          actionLabel="Reset Filters"
          onAction={() => {
            setSearchQuery('')
            setSelectedFilter('All')
          }}
        />
      ) : viewMode === 'list' ? (
        <Card className="border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] rounded-xl shadow-none overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#383838] bg-[#F8FAFC] dark:bg-[#171717] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4">Document</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Pages</th>
                  <th className="py-3 px-4">Chunks</th>
                  <th className="py-3 px-4">Size</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Uploaded</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#383838] text-xs">
                {filteredDocuments.map((doc) => (
                  <tr key={doc.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#242424] transition-colors">
                    <td className="py-3 px-4 font-medium text-[#171717] dark:text-[#F5F5F5] max-w-[260px] truncate">
                      <button
                        type="button"
                        onClick={() => setPreviewDocFilename(doc.filename)}
                        className="hover:text-[#3B82F6] text-left truncate block w-full"
                      >
                        {doc.filename}
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-[#EFF6FF] dark:bg-[#172B45] text-[#3B82F6] font-mono text-[11px] font-medium">
                        {doc.type}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[#64748B] dark:text-[#C0C0C0] tabular-nums">{doc.pages}</td>
                    <td className="py-3 px-4 text-[#64748B] dark:text-[#C0C0C0] tabular-nums">{doc.chunks}</td>
                    <td className="py-3 px-4 text-[#64748B] dark:text-[#C0C0C0] tabular-nums">{doc.size}</td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        {doc.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[#64748B]">{doc.uploadDate}</td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setPreviewDocFilename(doc.filename)}
                          className="h-7 w-7 text-[#64748B] dark:text-[#C0C0C0] hover:text-[#3B82F6]"
                          title="Open / Preview"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => navigate(`/chat?document=${encodeURIComponent(doc.filename)}`)}
                          className="h-7 w-7 text-[#64748B] dark:text-[#C0C0C0] hover:text-[#3B82F6]"
                          title="Ask AI about this document"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setSelectedDocDetails(doc)}
                          className="h-7 w-7 text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:hover:text-white"
                          title="View Details"
                        >
                          <Info className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeletingDoc(doc)}
                          className="h-7 w-7 text-[#64748B] dark:text-[#C0C0C0] hover:text-red-600"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDocuments.map((doc) => (
            <Card
              key={doc.id}
              className="border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] rounded-xl p-4 shadow-none flex flex-col justify-between gap-4 hover:border-[#3B82F6]/60 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#EFF6FF] dark:bg-[#172B45] text-[#3B82F6] font-mono text-[11px] font-medium">
                    {doc.type}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    {doc.status}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5] truncate" title={doc.filename}>
                  {doc.filename}
                </h3>
                <p className="text-xs text-[#64748B]">
                  {doc.pages} {doc.pages === 1 ? 'page' : 'pages'} · {doc.chunks} chunks · {doc.size}
                </p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-[#E5E7EB] dark:border-[#383838]">
                <span className="text-[11px] text-[#64748B]">{doc.uploadDate}</span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setPreviewDocFilename(doc.filename)}
                    className="h-7 w-7 text-[#64748B] dark:text-[#C0C0C0] hover:text-[#3B82F6]"
                    title="Open / Preview"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => navigate(`/chat?document=${encodeURIComponent(doc.filename)}`)}
                    className="h-7 w-7 text-[#64748B] dark:text-[#C0C0C0] hover:text-[#3B82F6]"
                    title="Ask AI"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setDeletingDoc(doc)}
                    className="h-7 w-7 text-[#64748B] dark:text-[#C0C0C0] hover:text-red-600"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Details Modal */}
      {selectedDocDetails && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">Document Details</h3>
              <button type="button" onClick={() => setSelectedDocDetails(null)} className="text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1.5 border-b border-[#E5E7EB] dark:border-[#383838]">
                <span className="text-[#64748B]">Filename</span>
                <span className="font-medium text-[#171717] dark:text-[#F5F5F5] truncate max-w-[230px]">{selectedDocDetails.filename}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#E5E7EB] dark:border-[#383838]">
                <span className="text-[#64748B]">Type</span>
                <span className="font-medium">{selectedDocDetails.type}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#E5E7EB] dark:border-[#383838]">
                <span className="text-[#64748B]">Pages</span>
                <span className="font-medium">{selectedDocDetails.pages}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#E5E7EB] dark:border-[#383838]">
                <span className="text-[#64748B]">Chunks</span>
                <span className="font-medium">{selectedDocDetails.chunks}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#E5E7EB] dark:border-[#383838]">
                <span className="text-[#64748B]">Size</span>
                <span className="font-medium">{selectedDocDetails.size}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[#64748B]">Uploaded</span>
                <span className="font-medium">{selectedDocDetails.uploadDate}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setSelectedDocDetails(null)}>
                Close
              </Button>
              <Button
                size="sm"
                className="bg-[#171717] text-white hover:bg-[#262626] dark:bg-white dark:text-[#171717]"
                onClick={() => {
                  const fn = selectedDocDetails.filename
                  setSelectedDocDetails(null)
                  setPreviewDocFilename(fn)
                }}
              >
                Open Viewer
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Single Delete Modal */}
      {deletingDoc && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl border border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] p-5 space-y-4">
            <div className="flex items-center gap-2.5 text-red-600">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-semibold">Delete Document?</h3>
            </div>
            <p className="text-xs text-[#64748B]">
              Are you sure you want to delete <strong className="text-[#171717] dark:text-[#F5F5F5]">{deletingDoc.filename}</strong>? Its vector chunks and file will be permanently removed.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setDeletingDoc(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={deleteMutation.isPending}
                onClick={confirmDeleteSingle}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                {deleteMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Delete'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete All Modal */}
      {confirmDeleteAllDocs && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl border border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] p-5 space-y-4">
            <div className="flex items-center gap-2.5 text-red-600">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-semibold">Remove All Documents?</h3>
            </div>
            <p className="text-xs text-[#64748B]">
              This will permanently remove all {backendDocuments.length} documents and indexed chunks from your workspace.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setConfirmDeleteAllDocs(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={deleteAllMutation.isPending}
                onClick={async () => {
                  try {
                    await deleteAllMutation.mutateAsync()
                    toast.success('Library Cleared', 'All documents were deleted.')
                    setConfirmDeleteAllDocs(false)
                  } catch {
                    toast.error('Error', 'Failed to remove all documents.')
                  }
                }}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                {deleteAllMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Remove All'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
