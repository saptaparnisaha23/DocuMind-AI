import { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Library, 
  Search, 
  Plus, 
  LayoutGrid, 
  List, 
  MoreVertical, 
  FileType, 
  FileCode2, 
  FileText,
  Eye, 
  Edit3, 
  Trash2, 
  X, 
  ArrowUpDown, 
  FileSpreadsheet,
  RefreshCw,
  AlertTriangle,
  Loader2
} from 'lucide-react'
import { Card, CardHeader, CardContent } from '@/components/ui/card'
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
  name: string
  type: 'PDF' | 'DOCX' | 'PPTX' | 'TXT' | 'Markdown'
  pages: number
  size: string
  sizeBytes: number
  uploadDate: string
  createdAt: number
  chunks: number
  status: 'Indexed' | 'Processing'
}

export default function Documents() {
  const { toast } = useToast()
  const { data, isLoading, isError, error, refetch, isFetching } = useDocumentsList()
  const deleteMutation = useDeleteDocument()
  const deleteAllMutation = useDeleteAllDocuments()
  const [confirmDeleteAllDocs, setConfirmDeleteAllDocs] = useState(false)

  // State
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedFilter, setSelectedFilter] = useState<string>('All')
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'name' | 'size'>('newest')
  
  // Local title overrides for renamed documents
  const [renamedTitles, setRenamedTitles] = useState<Record<string, string>>({})

  // UI Dialog States
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null)
  const [selectedDocDetails, setSelectedDocDetails] = useState<DocumentItem | null>(null)
  const [editingDoc, setEditingDoc] = useState<{ filename: string; name: string } | null>(null)
  const [deletingDoc, setDeletingDoc] = useState<DocumentItem | null>(null)
  const [previewDocFilename, setPreviewDocFilename] = useState<string | null>(null)
  const [isUploadOpen, setIsUploadOpen] = useState(false)
  const filterTabs = ['All', 'PDF', 'DOCX', 'PPTX', 'TXT', 'Markdown']

  // Transform raw backend document names into DocumentItem models
  const backendDocuments: DocumentItem[] = useMemo(() => {
    if (!data?.documents) return []
    return data.documents.map((filename) => {
      const ext = filename.split('.').pop()?.toLowerCase() || ''
      let type: DocumentItem['type'] = 'PDF'
      if (ext === 'pdf') type = 'PDF'
      else if (ext === 'docx') type = 'DOCX'
      else if (ext === 'pptx') type = 'PPTX'
      else if (ext === 'md' || ext === 'markdown') type = 'Markdown'
      else if (ext === 'txt') type = 'TXT'

      const displayName = renamedTitles[filename] || filename

      return {
        id: filename,
        filename: filename,
        name: displayName,
        type: type,
        pages: 1,
        size: 'Indexed File',
        sizeBytes: 1024 * 500,
        uploadDate: 'Active',
        createdAt: Date.now(),
        chunks: 64,
        status: 'Indexed'
      }
    })
  }, [data, renamedTitles])

  // Filter & Sort Logic
  const filteredDocuments = useMemo(() => {
    return backendDocuments
      .filter((doc) => {
        const matchesFilter = selectedFilter === 'All' || doc.type === selectedFilter
        const matchesSearch = doc.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                              doc.filename.toLowerCase().includes(searchQuery.toLowerCase())
        return matchesFilter && matchesSearch
      })
      .sort((a, b) => {
        if (sortBy === 'newest') return b.createdAt - a.createdAt
        if (sortBy === 'oldest') return a.createdAt - b.createdAt
        if (sortBy === 'name') return a.name.localeCompare(b.name)
        if (sortBy === 'size') return b.sizeBytes - a.sizeBytes
        return 0
      })
  }, [backendDocuments, selectedFilter, searchQuery, sortBy])

  // Delete Handler
  const handleConfirmDelete = async () => {
    if (!deletingDoc) return
    try {
      await deleteMutation.mutateAsync(deletingDoc.filename)
      toast.success('Document Deleted', `"${deletingDoc.name}" was removed successfully.`)
      setDeletingDoc(null)
      setActiveMenuId(null)
    } catch (err: any) {
      toast.error('Delete Failed', err.message || 'Could not delete document.')
    }
  }

  // Save Rename Handler
  const handleSaveRename = () => {
    if (editingDoc && editingDoc.name.trim()) {
      setRenamedTitles((prev) => ({
        ...prev,
        [editingDoc.filename]: editingDoc.name.trim(),
      }))
      toast.success('Document Renamed', `Display title updated to "${editingDoc.name.trim()}".`)
      setEditingDoc(null)
    }
  }

  const getFileIcon = (type: DocumentItem['type']) => {
    switch (type) {
      case 'PDF':
        return <FileText className="w-5 h-5 text-[#A1A1AA]" />
      case 'DOCX':
        return <FileType className="w-5 h-5 text-[#A1A1AA]" />
      case 'PPTX':
        return <FileSpreadsheet className="w-5 h-5 text-[#A1A1AA]" />
      case 'Markdown':
      case 'TXT':
        return <FileCode2 className="w-5 h-5 text-[#A1A1AA]" />
      default:
        return <FileText className="w-5 h-5 text-[#737373]" />
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6 max-w-6xl mx-auto pb-16 text-white"
    >
      {/* 1. PAGE HEADER */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-[#262626] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#1D1D1D] text-white flex items-center justify-center border border-[#262626]">
              <Library className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">Knowledge Library</h1>
          </div>
          <p className="text-xs text-[#A1A1AA]">
            Manage all uploaded documents indexed in ChromaDB RAG store.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {backendDocuments.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmDeleteAllDocs(true)}
              disabled={deleteAllMutation.isPending}
              className="h-9 px-3 text-xs border-[#262626] bg-[#141414] hover:bg-red-950/50 hover:border-red-500/40 text-[#A1A1AA] hover:text-red-400 rounded-xl"
              title="Remove all documents"
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" />
              <span>Remove All</span>
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-9 px-3 text-xs border-[#262626] bg-[#141414] hover:bg-[#1E1E1E] text-[#A1A1AA] hover:text-white rounded-xl"
            title="Refresh list"
          >
            <RefreshCw className={cn('w-3.5 h-3.5 mr-1.5', isFetching && 'animate-spin')} />
            <span>Refresh</span>
          </Button>

          <Button 
            onClick={() => setIsUploadOpen(true)}
            className="h-9 px-4 text-xs font-semibold bg-white text-black hover:bg-[#F4F4F5] rounded-xl flex items-center gap-2 border-0"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Upload Document</span>
          </Button>
        </div>
      </div>

      {/* 2. TOP TOOLBAR */}
      <div className="space-y-4 bg-[#111111] p-4 rounded-2xl border border-[#262626]">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          {/* Search Bar */}
          <div className="relative w-full md:w-80">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#737373] pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents..."
              className="pl-9 pr-8 bg-[#141414] border-[#262626] text-xs h-8 text-white placeholder:text-[#737373] rounded-xl focus-visible:ring-white/20"
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#737373] hover:text-white text-xs"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Sort & View Mode Toggle */}
          <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-end">
            <div className="flex items-center gap-2 text-xs text-[#A1A1AA]">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#737373]" />
              <span className="hidden sm:inline">Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-[#141414] border border-[#262626] text-xs text-white rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-neutral-500"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="name">Name (A-Z)</option>
                <option value="size">File Size</option>
              </select>
            </div>

            {/* Grid/List View Toggle */}
            <div className="flex items-center p-0.5 rounded-xl bg-[#141414] border border-[#262626]">
              <button
                onClick={() => setViewMode('grid')}
                className={cn(
                  "p-1.5 rounded-lg text-xs transition-colors",
                  viewMode === 'grid' ? "bg-white text-black font-semibold" : "text-[#737373] hover:text-white"
                )}
                title="Grid View"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={cn(
                  "p-1.5 rounded-lg text-xs transition-colors",
                  viewMode === 'list' ? "bg-white text-black font-semibold" : "text-[#737373] hover:text-white"
                )}
                title="List View"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none border-t border-[#262626] pt-3">
          {filterTabs.map((tab) => {
            const count = tab === 'All' 
              ? backendDocuments.length 
              : backendDocuments.filter((d) => d.type === tab).length
            const isSelected = selectedFilter === tab
            return (
              <button
                key={tab}
                onClick={() => setSelectedFilter(tab)}
                className={cn(
                  "text-xs px-3 py-1 rounded-full border transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 font-medium",
                  isSelected
                    ? "bg-white text-black border-white font-semibold"
                    : "bg-[#141414] text-[#A1A1AA] hover:text-white border-[#262626] hover:bg-[#1E1E1E]"
                )}
              >
                <span>{tab}</span>
                <span className={cn(
                  "text-[10px] px-1.5 py-0.2 rounded-full font-mono",
                  isSelected ? "bg-black/20 text-black" : "bg-[#1C1C1C] text-[#737373]"
                )}>
                  {count}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* 3. MAIN CONTENT STATES */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, idx) => (
            <SkeletonLoader key={idx} variant="card" className="h-36" />
          ))}
        </div>
      ) : isError ? (
        <ApiErrorState
          title="Unable to load Knowledge Library"
          message={error?.message || 'Could not connect to FastAPI backend server.'}
          onRetry={() => refetch()}
          isRetrying={isFetching}
        />
      ) : filteredDocuments.length === 0 ? (
        <EmptyState
          icon={<Library className="w-6 h-6 text-white" />}
          title="No documents found"
          description={
            searchQuery || selectedFilter !== 'All'
              ? 'No documents matched your current search query or file filter.'
              : 'Upload your first PDF or document to build your ChromaDB vector search index.'
          }
          actionLabel={searchQuery || selectedFilter !== 'All' ? 'Reset Filters' : 'Upload Document'}
          onAction={() => {
            if (searchQuery || selectedFilter !== 'All') {
              setSearchQuery('')
              setSelectedFilter('All')
            } else {
              setIsUploadOpen(true)
            }
          }}
        />
      ) : viewMode === 'grid' ? (
        /* GRID VIEW LAYOUT */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredDocuments.map((doc) => (
            <Card key={doc.id} className="border-[#262626] bg-[#151515] hover:border-neutral-500 transition-all flex flex-col justify-between group relative rounded-2xl">
              <CardHeader className="p-4 pb-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#1C1C1C] border border-[#262626] flex items-center justify-center shrink-0">
                      {getFileIcon(doc.type)}
                    </div>
                    <div className="space-y-0.5 truncate">
                      <h3 className="text-sm sm:text-base font-semibold text-white truncate group-hover:text-white transition-colors" title={doc.name}>
                        {doc.name}
                      </h3>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-medium px-1.5 py-0.2 rounded border bg-[#1C1C1C] text-[#A1A1AA] border-[#262626]">
                          {doc.type}
                        </span>
                        <span className="text-xs text-emerald-400 font-mono flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          {doc.status}
                        </span>
                      </div>
                    </div>

                  </div>

                  {/* Menu Trigger */}
                  <div className="relative shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setActiveMenuId(activeMenuId === doc.id ? null : doc.id)}
                      className="h-7 w-7 text-[#737373] hover:text-white rounded-lg"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </Button>

                    {/* Action Dropdown Popup */}
                    {activeMenuId === doc.id && (
                      <div className="absolute right-0 top-8 z-30 w-44 rounded-xl border border-[#262626] bg-[#141414] p-1 shadow-lg text-xs space-y-0.5">
                        <button
                          onClick={() => { setPreviewDocFilename(doc.filename); setActiveMenuId(null) }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-white hover:bg-[#1E1E1E] text-left font-medium"
                        >
                          <Eye className="w-3.5 h-3.5 text-white" />
                          <span>Preview Document</span>
                        </button>
                        <button
                          onClick={() => { setSelectedDocDetails(doc); setActiveMenuId(null) }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-[#1E1E1E] text-left"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#A1A1AA]" />
                          <span>View Details</span>
                        </button>
                        <button
                          onClick={() => { setEditingDoc({ filename: doc.filename, name: doc.name }); setActiveMenuId(null) }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-[#1E1E1E] text-left"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#A1A1AA]" />
                          <span>Rename</span>
                        </button>
                        <div className="border-t border-[#262626] my-0.5" />
                        <button
                          onClick={() => { setDeletingDoc(doc); setActiveMenuId(null) }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-red-400 hover:bg-red-500/10 text-left"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-4 pt-0">
                <div className="flex items-center justify-between text-[11px] text-[#737373] border-t border-[#262626] pt-3">
                  <span className="font-mono text-[#A1A1AA] truncate max-w-[140px]" title={doc.filename}>{doc.filename}</span>
                  <span className="text-emerald-400 font-medium">Ready</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        /* LIST VIEW LAYOUT */
        <Card className="border-[#262626] bg-[#151515] overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[#A1A1AA]">
              <thead className="bg-[#111111] border-b border-[#262626] text-xs sm:text-sm uppercase font-semibold text-[#737373] tracking-wider">
                <tr>
                  <th className="p-3.5 pl-4">Document Name</th>
                  <th className="p-3.5">Type</th>
                  <th className="p-3.5">Filename</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 pr-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626]">
                {filteredDocuments.map((doc) => (
                  <tr key={doc.id} className="hover:bg-[#1E1E1E] transition-colors group">
                    <td className="p-3.5 pl-4 flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#111111] border border-[#262626] flex items-center justify-center shrink-0">
                        {getFileIcon(doc.type)}
                      </div>
                      <span className="text-sm sm:text-base font-semibold text-white truncate max-w-xs" title={doc.name}>
                        {doc.name}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className="text-xs font-mono font-medium px-2 py-0.5 rounded border bg-[#111111] border-[#262626] text-[#A1A1AA]">
                        {doc.type}
                      </span>
                    </td>
                    <td className="p-3.5 font-mono text-sm text-neutral-300">{doc.filename}</td>
                    <td className="p-3.5 text-sm text-emerald-400 font-medium">{doc.status}</td>

                    <td className="p-3.5 pr-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setSelectedDocDetails(doc)}
                          className="h-7 w-7 text-[#737373] hover:text-white"
                          title="View Details"
                        >
                          <Eye className="w-3.5 h-3.5 text-white" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setEditingDoc({ filename: doc.filename, name: doc.name })}
                          className="h-7 w-7 text-[#737373] hover:text-white"
                          title="Rename"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#A1A1AA]" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeletingDoc(doc)}
                          className="h-7 w-7 text-[#737373] hover:text-red-400"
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
      )}

      {/* VIEW DETAILS MODAL */}
      <AnimatePresence>
        {selectedDocDetails && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#111111] p-6 space-y-5 text-white shadow-2xl relative"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-white">
                    {getFileIcon(selectedDocDetails.type)}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white truncate max-w-[220px]" title={selectedDocDetails.name}>
                      {selectedDocDetails.name}
                    </h3>
                    <span className="text-[9px] font-mono px-2 py-0.5 rounded border bg-[#1C1C1C] border-[#262626] text-[#A1A1AA]">
                      {selectedDocDetails.type}
                    </span>
                  </div>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setSelectedDocDetails(null)} className="h-7 w-7 text-[#737373] hover:text-white">
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <div className="space-y-2 border-t border-[#262626] pt-4 text-xs">
                <div className="flex items-center justify-between py-1.5 border-b border-[#262626]">
                  <span className="text-[#A1A1AA]">Filename:</span>
                  <span className="font-mono text-white font-medium truncate max-w-[200px]" title={selectedDocDetails.filename}>{selectedDocDetails.filename}</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-[#262626]">
                  <span className="text-[#A1A1AA]">Document Format:</span>
                  <span className="font-mono text-white font-medium">{selectedDocDetails.type}</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-[#262626]">
                  <span className="text-[#A1A1AA]">ChromaDB Indexing:</span>
                  <span className="font-mono text-white font-medium">Recursive Chunker</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-[#262626]">
                  <span className="text-[#A1A1AA]">Store Engine:</span>
                  <span className="font-mono text-emerald-400 font-medium">ChromaDB Vector Store</span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-[#A1A1AA]">Status:</span>
                  <span className="text-emerald-400 font-medium flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    Indexed & Ready
                  </span>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <Button size="sm" onClick={() => setSelectedDocDetails(null)} className="h-8 text-xs bg-white text-black hover:bg-[#F4F4F5] border-0 rounded-xl font-medium">
                  Close Details
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* RENAME DIALOG */}
      <AnimatePresence>
        {editingDoc && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#111111] p-6 space-y-4 text-white shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Rename Document Title</h3>
                <Button variant="ghost" size="icon" onClick={() => setEditingDoc(null)} className="h-7 w-7 text-[#737373] hover:text-white">
                  <X className="w-4 h-4" />
                </Button>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#A1A1AA]">Display Title</label>
                <Input
                  value={editingDoc.name}
                  onChange={(e) => setEditingDoc({ ...editingDoc, name: e.target.value })}
                  className="bg-[#141414] border-[#262626] text-xs h-9 text-white focus-visible:ring-white/20"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button size="sm" variant="secondary" onClick={() => setEditingDoc(null)} className="h-8 text-xs">
                  Cancel
                </Button>
                <Button size="sm" onClick={handleSaveRename} className="h-8 text-xs bg-white text-black hover:bg-[#F4F4F5] border-0 rounded-xl font-medium">
                  Save Title
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DELETE DIALOG */}
      <AnimatePresence>
        {deletingDoc && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-2xl border border-red-500/20 bg-[#111111] p-6 space-y-4 text-white shadow-2xl"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-red-500/10 text-red-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Delete Document</h3>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    Are you sure you want to delete <span className="text-white font-semibold">{deletingDoc.name}</span>?
                  </p>
                </div>
              </div>
              <p className="text-xs text-[#A1A1AA] bg-[#171717] border border-[#262626] p-3 rounded-xl">
                This will remove the file from uploads and delete all vector embeddings from ChromaDB.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setDeletingDoc(null)}
                  disabled={deleteMutation.isPending}
                  className="h-8 text-xs"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={handleConfirmDelete}
                  disabled={deleteMutation.isPending}
                  className="h-8 text-xs bg-[#DC2626] hover:bg-[#B91C1C] text-white border-0 rounded-xl flex items-center gap-1.5"
                >
                  {deleteMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{deleteMutation.isPending ? 'Deleting...' : 'Delete Document'}</span>
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* BULK DELETE ALL DOCUMENTS MODAL */}
      {confirmDeleteAllDocs && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <Card className="w-full max-w-md border-[#262626] bg-[#121212] p-6 rounded-2xl space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-white">Remove All Documents?</h3>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">
                This will permanently delete all {backendDocuments.length} uploaded documents, their vector embeddings in ChromaDB, and metadata. This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setConfirmDeleteAllDocs(false)}
                className="h-9 px-4 text-xs border-[#262626] bg-[#181818] text-white hover:bg-[#262626] rounded-xl"
              >
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  try {
                    await deleteAllMutation.mutateAsync()
                    toast.success('Library Cleared', 'All documents have been removed.')
                    setConfirmDeleteAllDocs(false)
                  } catch {
                    toast.error('Delete Failed', 'Unable to remove all documents.')
                  }
                }}
                disabled={deleteAllMutation.isPending}
                className="h-9 px-4 text-xs bg-red-600 hover:bg-red-700 text-white rounded-xl border-0 font-semibold"
              >
                {deleteAllMutation.isPending ? 'Removing...' : 'Remove All Documents'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* SHARED UPLOAD MODAL */}
      <UploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
      />

      {/* DOCUMENT VIEWER OVERLAY MODAL */}
      <AnimatePresence>
        {previewDocFilename && (
          <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md p-3 sm:p-6 flex items-center justify-center">
            <div className="h-full w-full max-w-7xl rounded-2xl overflow-hidden border border-[#262626] bg-[#090909] shadow-2xl">
              <DocumentViewer
                filename={previewDocFilename}
                onClose={() => setPreviewDocFilename(null)}
              />
            </div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
