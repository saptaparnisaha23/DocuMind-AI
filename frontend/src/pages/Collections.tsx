import { useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Boxes,
  Plus,
  Search,
  MoreVertical,
  ArrowLeft,
  FileText,
  UploadCloud,
  Sparkles,
  Trash2,
  Edit3,
  Copy,
  FolderOpen,
  Eye,
  MessageSquare,
  Loader2,
  X,
  Check,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast'
import { DocumentViewer } from '@/components/viewer/DocumentViewer'
import { useDocumentsList } from '@/api/documents'
import {
  useCollections,
  useCollectionDetail,
  useCreateCollection,
  useUpdateCollection,
  useDuplicateCollection,
  useDeleteCollection,
  useAddDocumentsToCollection,
  useRemoveDocumentFromCollection,
  useUploadToCollection,
  useRenameCollectionSession,
  useDeleteCollectionSession,
  type CollectionItem,
} from '@/api/collections'

type CollectionSort = 'updated' | 'created' | 'alpha' | 'docs'
type DocSort = 'added' | 'name' | 'pages' | 'size'

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export default function Collections() {
  const { collectionId } = useParams<{ collectionId?: string }>()
  if (collectionId) {
    return <CollectionDetailView collectionId={collectionId} />
  }
  return <CollectionsOverview />
}

function CollectionsOverview() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { data, isLoading } = useCollections()
  const { data: allDocsData } = useDocumentsList()
  const createMutation = useCreateCollection()
  const updateMutation = useUpdateCollection()
  const duplicateMutation = useDuplicateCollection()
  const deleteMutation = useDeleteCollection()
  const uploadToColMutation = useUploadToCollection()

  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<CollectionSort>('updated')
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)

  // Create / Edit Modal
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingCol, setEditingCol] = useState<CollectionItem | null>(null)
  const [formName, setFormName] = useState('')
  const [formDesc, setFormDesc] = useState('')
  const [formTags, setFormTags] = useState('')
  const [selectedExistingDocs, setSelectedExistingDocs] = useState<string[]>([])
  const [pendingUploadFiles, setPendingUploadFiles] = useState<File[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Delete Confirmation Modal
  const [deletingCol, setDeletingCol] = useState<CollectionItem | null>(null)

  const collections = data?.collections || []
  const summary = data?.summary || { total_collections: 0, total_documents: 0, total_pages: 0, latest_updated_at: null }
  const availableDocs = allDocsData?.documents || []

  const filteredCollections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const list = collections.filter((c) => {
      if (!q) return true
      return (
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
      )
    })

    return [...list].sort((a, b) => {
      if (sortBy === 'alpha') return a.name.localeCompare(b.name)
      if (sortBy === 'docs') return b.doc_count - a.doc_count
      if (sortBy === 'created') return (b.created_at || '').localeCompare(a.created_at || '')
      return (b.updated_at || '').localeCompare(a.updated_at || '')
    })
  }, [collections, searchQuery, sortBy])

  const openCreateModal = () => {
    setEditingCol(null)
    setFormName('')
    setFormDesc('')
    setFormTags('')
    setSelectedExistingDocs([])
    setPendingUploadFiles([])
    setIsFormOpen(true)
  }

  const openEditModal = (col: CollectionItem) => {
    setEditingCol(col)
    setFormName(col.name)
    setFormDesc(col.description)
    setFormTags(col.tags.join(', '))
    setSelectedExistingDocs(col.document_filenames || [])
    setPendingUploadFiles([])
    setOpenMenuId(null)
    setIsFormOpen(true)
  }

  const handleSaveCollection = async () => {
    const trimmed = formName.trim()
    if (trimmed.length < 2) {
      toast.error('Invalid Name', 'Collection name must be at least 2 characters.')
      return
    }
    const tagsArr = formTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)

    try {
      if (editingCol) {
        await updateMutation.mutateAsync({
          id: editingCol.id,
          payload: { name: trimmed, description: formDesc.trim(), tags: tagsArr },
        })
        toast.success('Updated', `Collection "${trimmed}" updated.`)
      } else {
        const res = await createMutation.mutateAsync({
          name: trimmed,
          description: formDesc.trim(),
          tags: tagsArr,
          document_filenames: selectedExistingDocs,
        })
        if (pendingUploadFiles.length > 0 && res.collection?.id) {
          await uploadToColMutation.mutateAsync({ id: res.collection.id, files: pendingUploadFiles })
        }
        toast.success('Collection Created', `"${trimmed}" saved to your workspace.`)
      }
      setIsFormOpen(false)
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Unable to save collection.'
      toast.error('Error', msg)
    }
  }

  const isSaving = createMutation.isPending || updateMutation.isPending || uploadToColMutation.isPending

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6 max-w-6xl mx-auto pb-12 text-[#09090B] dark:text-[#171717] dark:text-white"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-[#E2E8F0] dark:border-[#383838] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#F4F4F5] dark:bg-[#1D1D1D] text-[#09090B] dark:text-[#171717] dark:text-white flex items-center justify-center border border-[#E2E8F0] dark:border-[#383838]">
              <Boxes className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Workspaces</h1>
          </div>
          <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
            Organize documents into persistent research collections with scoped AI retrieval and chat history.
          </p>
        </div>
        <Button
          onClick={openCreateModal}
          className="h-9 px-4 text-xs font-semibold bg-zinc-900 dark:bg-white text-[#171717] dark:text-white dark:text-black hover:bg-zinc-800 dark:hover:bg-[#F4F4F5] rounded-xl flex items-center gap-2 border-0"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>New Collection</span>
        </Button>
      </div>

      {/* Overview Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#242424] p-3.5 rounded-2xl">
          <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Total Collections</div>
          <div className="text-lg font-bold mt-0.5">{summary.total_collections}</div>
        </Card>
        <Card className="border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#242424] p-3.5 rounded-2xl">
          <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Documents Across Collections</div>
          <div className="text-lg font-bold mt-0.5">{summary.total_documents}</div>
        </Card>
        <Card className="border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#242424] p-3.5 rounded-2xl">
          <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Total Indexed Pages</div>
          <div className="text-lg font-bold mt-0.5">{summary.total_pages}</div>
        </Card>
        <Card className="border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#242424] p-3.5 rounded-2xl">
          <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Recently Updated</div>
          <div className="text-xs font-mono font-medium mt-1.5 truncate">
            {summary.latest_updated_at || 'No activity yet'}
          </div>
        </Card>
      </div>

      {/* Search & Sort Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#F8FAFC] dark:bg-[#171717] p-3 rounded-2xl border border-[#E2E8F0] dark:border-[#383838]">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#C0C0C0] pointer-events-none" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search collections by name, description, or tag..."
            className="pl-9 bg-white dark:bg-[#242424] border-[#E2E8F0] dark:border-[#383838] text-xs h-8 rounded-xl"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Sort:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as CollectionSort)}
            className="h-8 px-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#242424] text-xs"
          >
            <option value="updated">Recently Updated</option>
            <option value="created">Recently Created</option>
            <option value="alpha">Alphabetical</option>
            <option value="docs">Most Documents</option>
          </select>
        </div>
      </div>

      {/* Collection Cards or Empty States */}
      {isLoading ? (
        <Card className="border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#151515] p-10 text-center rounded-2xl">
          <div className="py-10 flex flex-col items-center space-y-3">
            <Loader2 className="w-6 h-6 animate-spin" />
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">Loading collections...</p>
          </div>
        </Card>
      ) : collections.length === 0 ? (
        <Card className="border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#151515] p-10 text-center rounded-2xl">
          <div className="py-12 flex flex-col items-center justify-center space-y-4 max-w-md mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-[#F4F4F5] dark:bg-[#242424] border border-[#E2E8F0] dark:border-[#383838] flex items-center justify-center">
              <Boxes className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold tracking-tight">No Collections Created Yet</h2>
              <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                Group related documents into collections for isolated AI retrieval, document insights, and dedicated chat history.
              </p>
            </div>
            <Button
              size="sm"
              onClick={openCreateModal}
              className="h-9 px-5 text-xs bg-zinc-900 dark:bg-white text-[#171717] dark:text-white dark:text-black hover:bg-zinc-800 dark:hover:bg-[#F4F4F5] rounded-xl flex items-center gap-2 font-medium border-0"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Create New Collection</span>
            </Button>
          </div>
        </Card>
      ) : filteredCollections.length === 0 ? (
        <Card className="border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#151515] p-10 text-center rounded-2xl">
          <div className="py-8 space-y-2">
            <h2 className="text-sm font-semibold">No Matching Collections</h2>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
              No collections match "{searchQuery}". Try another name, description, or tag.
            </p>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCollections.map((col) => (
            <Card
              key={col.id}
              onClick={() => navigate(`/collections/${encodeURIComponent(col.id)}`)}
              className="border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#151515] hover:border-[#09090B] dark:hover:border-white/60 transition-all rounded-2xl p-5 cursor-pointer relative flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold truncate">{col.name}</h3>
                    <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] line-clamp-2 mt-1">
                      {col.description || 'No description provided.'}
                    </p>
                  </div>
                  <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setOpenMenuId(openMenuId === col.id ? null : col.id)}
                      className="p-1.5 rounded-lg hover:bg-[#F4F4F5] dark:hover:bg-[#E5E7EB] dark:bg-[#242424] text-[#52525B] dark:text-[#A1A1AA]"
                      title="Collection actions"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                    {openMenuId === col.id && (
                      <div className="absolute right-0 mt-1 w-44 rounded-xl border border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#242424] shadow-xl py-1 z-30 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null)
                            navigate(`/collections/${encodeURIComponent(col.id)}`)
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-[#F4F4F5] dark:hover:bg-[#F1F5F9] dark:bg-[#242424] flex items-center gap-2"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>Open</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(col)}
                          className="w-full px-3 py-2 text-left hover:bg-[#F4F4F5] dark:hover:bg-[#F1F5F9] dark:bg-[#242424] flex items-center gap-2"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Rename / Edit Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null)
                            navigate(`/collections/${encodeURIComponent(col.id)}`)
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-[#F4F4F5] dark:hover:bg-[#F1F5F9] dark:bg-[#242424] flex items-center gap-2"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Manage Documents</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setOpenMenuId(null)
                            try {
                              await duplicateMutation.mutateAsync(col.id)
                              toast.success('Duplicated', `Created a copy of "${col.name}".`)
                            } catch {
                              toast.error('Error', 'Failed to duplicate collection.')
                            }
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-[#F4F4F5] dark:hover:bg-[#F1F5F9] dark:bg-[#242424] flex items-center gap-2"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Duplicate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null)
                            setDeletingCol(col)
                          }}
                          className="w-full px-3 py-2 text-left text-red-500 hover:bg-red-500/10 flex items-center gap-2"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {col.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {col.tags.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="text-[10px] px-2 py-0.5 rounded-md bg-[#F4F4F5] dark:bg-[#242424] border border-[#E2E8F0] dark:border-[#383838] text-[#52525B] dark:text-[#D4D4D8]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#383838] space-y-1.5 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                <div className="flex items-center justify-between">
                  <span>{col.doc_count} docs · {col.total_pages} pages</span>
                  <span className="font-mono">
                    {col.doc_count === 0
                      ? 'Empty'
                      : col.indexed_count === col.doc_count
                      ? 'Indexed'
                      : `${col.indexed_count}/${col.doc_count} Indexed`}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px]">
                  <span>Updated: {col.updated_at}</span>
                  {col.last_chat_at && <span>Chat: {col.last_chat_at}</span>}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Collection Dialog */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <Card className="w-full max-w-lg border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] text-[#09090B] dark:text-[#171717] dark:text-white p-6 rounded-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">{editingCol ? 'Edit Collection' : 'Create New Collection'}</h3>
              <button type="button" onClick={() => setIsFormOpen(false)} className="p-1 text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Collection Name *</label>
                <Input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g., Quantitative Aptitude Prep"
                  className="bg-[#F8FAFC] dark:bg-[#171717] border-[#E2E8F0] dark:border-[#383838] text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">Description (optional)</label>
                <Input
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Short description of this workspace..."
                  className="bg-[#F8FAFC] dark:bg-[#171717] border-[#E2E8F0] dark:border-[#383838] text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">Tags (comma-separated, optional)</label>
                <Input
                  value={formTags}
                  onChange={(e) => setFormTags(e.target.value)}
                  placeholder="e.g., finance, exam, unit-4"
                  className="bg-[#F8FAFC] dark:bg-[#171717] border-[#E2E8F0] dark:border-[#383838] text-xs"
                />
              </div>

              {!editingCol && availableDocs.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Add Existing Documents (optional)</label>
                  <div className="max-h-36 overflow-y-auto rounded-xl border border-[#E2E8F0] dark:border-[#383838] p-2 space-y-1 bg-[#F8FAFC] dark:bg-[#171717]">
                    {availableDocs.map((docName) => {
                      const checked = selectedExistingDocs.includes(docName)
                      return (
                        <label
                          key={docName}
                          className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#E4E4E7]/50 dark:hover:bg-[#F1F5F9] dark:bg-[#242424] text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedExistingDocs((prev) =>
                                checked ? prev.filter((d) => d !== docName) : [...prev, docName]
                              )
                            }
                          />
                          <span className="truncate">{docName}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              )}

              {!editingCol && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Upload New Documents (optional)</label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.docx,.pptx,.txt,.md"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files) {
                        setPendingUploadFiles(Array.from(e.target.files))
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full h-9 text-xs border-dashed border-[#E2E8F0] dark:border-[#383838] bg-[#F8FAFC] dark:bg-[#171717]"
                  >
                    <UploadCloud className="w-3.5 h-3.5 mr-2" />
                    <span>
                      {pendingUploadFiles.length > 0
                        ? `${pendingUploadFiles.length} file(s) selected`
                        : 'Select PDF, DOCX, PPTX, TXT, or MD files'}
                    </span>
                  </Button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setIsFormOpen(false)}
                className="h-9 px-4 text-xs border-[#E2E8F0] dark:border-[#383838]"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveCollection}
                disabled={isSaving}
                className="h-9 px-4 text-xs bg-zinc-900 dark:bg-white text-[#171717] dark:text-white dark:text-black rounded-xl font-semibold border-0"
              >
                {isSaving ? 'Saving...' : editingCol ? 'Save Changes' : 'Create Collection'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingCol && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <Card className="w-full max-w-md border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] text-[#09090B] dark:text-[#171717] dark:text-white p-6 rounded-2xl space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-base font-bold">Delete Collection "{deletingCol.name}"?</h3>
              <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                This removes the collection and its scoped chat history. Original documents remain untouched in your Knowledge Library.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button variant="outline" onClick={() => setDeletingCol(null)} className="h-9 px-4 text-xs">
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  try {
                    await deleteMutation.mutateAsync(deletingCol.id)
                    toast.success('Deleted', `Collection "${deletingCol.name}" deleted.`)
                    setDeletingCol(null)
                  } catch {
                    toast.error('Error', 'Failed to delete collection.')
                  }
                }}
                disabled={deleteMutation.isPending}
                className="h-9 px-4 text-xs bg-red-600 hover:bg-red-700 text-[#171717] dark:text-white rounded-xl border-0 font-semibold"
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete Collection'}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </motion.div>
  )
}

function CollectionDetailView({ collectionId }: { collectionId: string }) {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { data, isLoading, isError } = useCollectionDetail(collectionId)
  const { data: allDocsData } = useDocumentsList()
  const updateMutation = useUpdateCollection()
  const addDocsMutation = useAddDocumentsToCollection()
  const removeDocMutation = useRemoveDocumentFromCollection()
  const uploadMutation = useUploadToCollection()
  const renameSessionMutation = useRenameCollectionSession()
  const deleteSessionMutation = useDeleteCollectionSession()

  const [docSearch, setDocSearch] = useState('')
  const [docSort, setDocSort] = useState<DocSort>('added')
  const [previewDoc, setPreviewDoc] = useState<string | null>(null)
  const [isAddDocsOpen, setIsAddDocsOpen] = useState(false)
  const [docsToAdd, setDocsToAdd] = useState<string[]>([])
  const [removingDoc, setRemovingDoc] = useState<string | null>(null)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [editName, setEditName] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [editTags, setEditTags] = useState('')
  const [editingSessId, setEditingSessId] = useState<string | null>(null)
  const [editingSessTitle, setEditingSessTitle] = useState('')
  const uploadInputRef = useRef<HTMLInputElement>(null)

  const col = data?.collection
  const docs = data?.documents || []
  const sessions = data?.sessions || []

  const existingNames = new Set(docs.map((d) => d.filename))
  const addableLibraryDocs = (allDocsData?.documents || []).filter((fn) => !existingNames.has(fn))

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase()
    const list = docs.filter((d) => !q || d.filename.toLowerCase().includes(q))
    return [...list].sort((a, b) => {
      if (docSort === 'name') return a.filename.localeCompare(b.filename)
      if (docSort === 'pages') return b.pages - a.pages
      if (docSort === 'size') return b.file_size - a.file_size
      return (b.added_at || '').localeCompare(a.added_at || '')
    })
  }, [docs, docSearch, docSort])

  if (isLoading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-6 h-6 animate-spin" />
        <p className="text-xs text-[#64748B] dark:text-[#C0C0C0]">Loading collection...</p>
      </div>
    )
  }

  if (isError || !col) {
    return (
      <div className="max-w-3xl mx-auto py-16 text-center space-y-4">
        <h2 className="text-base font-bold">Collection Not Found</h2>
        <Button onClick={() => navigate('/collections')} variant="outline" className="text-xs">
          Back to Workspaces
        </Button>
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6 max-w-6xl mx-auto pb-12 text-[#09090B] dark:text-[#171717] dark:text-white"
    >
      {/* Back + Header */}
      <div className="space-y-3 border-b border-[#E2E8F0] dark:border-[#383838] pb-4">
        <button
          type="button"
          onClick={() => navigate('/collections')}
          className="inline-flex items-center gap-1.5 text-xs text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-[#171717] dark:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Workspaces</span>
        </button>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold tracking-tight">{col.name}</h1>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
              {col.description || 'No description provided.'}
            </p>
            {col.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {col.tags.map((t) => (
                  <span
                    key={t}
                    className="text-[10px] px-2 py-0.5 rounded-md bg-[#F4F4F5] dark:bg-[#242424] border border-[#E2E8F0] dark:border-[#383838]"
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setEditName(col.name)
                setEditDesc(col.description)
                setEditTags(col.tags.join(', '))
                setIsEditOpen(true)
              }}
              className="h-9 px-3.5 text-xs border-[#E2E8F0] dark:border-[#383838] rounded-xl"
            >
              <Edit3 className="w-3.5 h-3.5 mr-1.5" />
              <span>Edit Collection</span>
            </Button>
            <Button
              size="sm"
              onClick={() =>
                navigate(`/chat?collection_id=${encodeURIComponent(col.id)}`, {
                  state: { newSession: Date.now() },
                })
              }
              className="h-9 px-4 text-xs font-semibold bg-zinc-900 dark:bg-white text-[#171717] dark:text-white dark:text-black hover:bg-zinc-800 dark:hover:bg-[#F4F4F5] rounded-xl border-0 flex items-center gap-2"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask AI about this collection</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Collection Insights */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <Card className="border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#242424] p-3.5 rounded-2xl">
          <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Documents</div>
          <div className="text-lg font-bold mt-0.5">{col.doc_count}</div>
        </Card>
        <Card className="border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#242424] p-3.5 rounded-2xl">
          <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Total Pages</div>
          <div className="text-lg font-bold mt-0.5">{col.total_pages}</div>
        </Card>
        <Card className="border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#242424] p-3.5 rounded-2xl">
          <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Indexed Chunks</div>
          <div className="text-lg font-bold mt-0.5">{col.total_chunks}</div>
        </Card>
        <Card className="border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#242424] p-3.5 rounded-2xl">
          <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Storage Used</div>
          <div className="text-lg font-bold mt-0.5">{formatBytes(col.total_size_bytes)}</div>
        </Card>
        <Card className="border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#242424] p-3.5 rounded-2xl">
          <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">Status Breakdown</div>
          <div className="text-xs font-mono mt-1.5">
            {col.indexed_count} Indexed · {col.processing_count} Proc · {col.failed_count} Failed
          </div>
        </Card>
      </div>

      {/* Document Management */}
      <Card className="border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#242424] rounded-2xl">
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-sm font-bold">Collection Documents ({docs.length})</h2>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={uploadInputRef}
                type="file"
                multiple
                accept=".pdf,.docx,.pptx,.txt,.md"
                className="hidden"
                onChange={async (e) => {
                  const files = e.target.files ? Array.from(e.target.files) : []
                  if (files.length === 0) return
                  try {
                    await uploadMutation.mutateAsync({ id: col.id, files })
                    toast.success('Uploaded', `Indexed ${files.length} file(s) into "${col.name}".`)
                  } catch (err: any) {
                    toast.error('Upload Failed', err?.response?.data?.detail || err?.message || 'Upload error')
                  } finally {
                    if (uploadInputRef.current) uploadInputRef.current.value = ''
                  }
                }}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDocsToAdd([])
                  setIsAddDocsOpen(true)
                }}
                className="h-8 px-3 text-xs rounded-xl border-[#E2E8F0] dark:border-[#383838]"
              >
                <Plus className="w-3.5 h-3.5 mr-1.5" />
                <span>Add Existing</span>
              </Button>
              <Button
                size="sm"
                onClick={() => uploadInputRef.current?.click()}
                disabled={uploadMutation.isPending}
                className="h-8 px-3 text-xs rounded-xl bg-zinc-900 dark:bg-white text-[#171717] dark:text-white dark:text-black border-0 font-semibold"
              >
                <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                <span>{uploadMutation.isPending ? 'Uploading...' : 'Upload New'}</span>
              </Button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
              <Input
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                placeholder="Search collection documents..."
                className="pl-9 h-8 text-xs rounded-xl bg-[#F8FAFC] dark:bg-[#171717] border-[#E2E8F0] dark:border-[#383838]"
              />
            </div>
            <select
              value={docSort}
              onChange={(e) => setDocSort(e.target.value as DocSort)}
              className="h-8 px-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#383838] bg-[#F8FAFC] dark:bg-[#171717] text-xs"
            >
              <option value="added">Recently Added</option>
              <option value="name">Name (A-Z)</option>
              <option value="pages">Most Pages</option>
              <option value="size">File Size</option>
            </select>
          </div>

          {filteredDocs.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#52525B] dark:text-[#A1A1AA]">
              {docs.length === 0
                ? 'No documents in this collection yet. Add existing files or upload new ones above.'
                : 'No documents match your search.'}
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0] dark:divide-[#383838]">
              {filteredDocs.map((d) => (
                <div key={d.filename} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="w-4 h-4 shrink-0 text-[#52525B] dark:text-[#A1A1AA]" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{d.filename}</div>
                      <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                        {d.extension} · {d.pages} pages · {formatBytes(d.file_size)} · {d.chunks} chunks ·{' '}
                        <span className="font-mono">{d.status}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPreviewDoc(d.filename)}
                      className="h-7 px-2.5 text-[11px] rounded-lg border-[#E2E8F0] dark:border-[#383838]"
                    >
                      <Eye className="w-3 h-3 mr-1" />
                      <span>Preview</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setRemovingDoc(d.filename)}
                      className="h-7 px-2.5 text-[11px] rounded-lg border-[#E2E8F0] dark:border-[#383838] hover:text-red-500"
                    >
                      <Trash2 className="w-3 h-3 mr-1" />
                      <span>Remove</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Collection-Specific Chat History */}
      <Card className="border-[#E2E8F0] dark:border-[#383838] bg-white dark:bg-[#242424] rounded-2xl">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Collection Chat History ({sessions.length})</h2>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                navigate(`/chat?collection_id=${encodeURIComponent(col.id)}`, {
                  state: { newSession: Date.now() },
                })
              }
              className="h-8 px-3 text-xs rounded-xl border-[#E2E8F0] dark:border-[#383838]"
            >
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              <span>New Collection Chat</span>
            </Button>
          </div>

          {sessions.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#52525B] dark:text-[#A1A1AA]">
              No conversations in this collection yet. Click "Ask AI about this collection" to start one.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0] dark:divide-[#383838]">
              {sessions.map((s) => (
                <div key={s.session_id} className="py-3 flex items-center justify-between gap-3">
                  {editingSessId === s.session_id ? (
                    <div className="flex items-center gap-2 flex-1">
                      <Input
                        value={editingSessTitle}
                        onChange={(e) => setEditingSessTitle(e.target.value)}
                        className="h-8 text-xs"
                      />
                      <Button
                        size="sm"
                        onClick={async () => {
                          if (!editingSessTitle.trim()) return
                          await renameSessionMutation.mutateAsync({
                            collectionId: col.id,
                            sessionId: s.session_id,
                            title: editingSessTitle.trim(),
                          })
                          setEditingSessId(null)
                        }}
                        className="h-8 px-2.5 text-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/chat?session_id=${encodeURIComponent(s.session_id)}&collection_id=${encodeURIComponent(col.id)}`
                          )
                        }
                        className="flex items-center gap-3 text-left min-w-0 flex-1 hover:underline"
                      >
                        <MessageSquare className="w-4 h-4 shrink-0 text-[#52525B] dark:text-[#A1A1AA]" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{s.title}</div>
                          <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                            {s.messages} messages · {s.last_activity}
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSessId(s.session_id)
                            setEditingSessTitle(s.title)
                          }}
                          className="p-1.5 rounded-lg hover:bg-[#F4F4F5] dark:hover:bg-[#E5E7EB] dark:bg-[#242424]"
                          title="Rename conversation"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteSessionMutation.mutateAsync({
                              collectionId: col.id,
                              sessionId: s.session_id,
                            })
                            toast.success('Deleted', 'Conversation removed.')
                          }}
                          className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-500"
                          title="Delete conversation"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Existing Docs Modal */}
      {isAddDocsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <Card className="w-full max-w-md border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] text-[#09090B] dark:text-[#171717] dark:text-white p-6 rounded-2xl space-y-4">
            <h3 className="text-base font-bold">Add Existing Documents</h3>
            {addableLibraryDocs.length === 0 ? (
              <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                All Knowledge Library documents are already in this collection.
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-1 border border-[#E2E8F0] dark:border-[#383838] rounded-xl p-2">
                {addableLibraryDocs.map((fn) => {
                  const checked = docsToAdd.includes(fn)
                  return (
                    <label key={fn} className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setDocsToAdd((prev) => (checked ? prev.filter((x) => x !== fn) : [...prev, fn]))
                        }
                      />
                      <span className="truncate">{fn}</span>
                    </label>
                  )
                })}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsAddDocsOpen(false)} className="h-8 px-3 text-xs">
                Cancel
              </Button>
              <Button
                disabled={docsToAdd.length === 0 || addDocsMutation.isPending}
                onClick={async () => {
                  await addDocsMutation.mutateAsync({ id: col.id, filenames: docsToAdd })
                  toast.success('Added', `Added ${docsToAdd.length} document(s).`)
                  setIsAddDocsOpen(false)
                }}
                className="h-8 px-4 text-xs bg-zinc-900 dark:bg-white text-[#171717] dark:text-white dark:text-black border-0"
              >
                Add Selected
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Remove Document From Collection Confirmation */}
      {removingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <Card className="w-full max-w-md border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] text-[#09090B] dark:text-[#171717] dark:text-white p-6 rounded-2xl space-y-4">
            <h3 className="text-base font-bold">Remove "{removingDoc}"?</h3>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
              This removes the document from this collection only. The original file remains in your Knowledge Library.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRemovingDoc(null)} className="h-8 px-3 text-xs">
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  await removeDocMutation.mutateAsync({ id: col.id, filename: removingDoc })
                  toast.success('Removed', `"${removingDoc}" removed from collection.`)
                  setRemovingDoc(null)
                }}
                className="h-8 px-4 text-xs bg-red-600 text-white border-0"
              >
                Remove
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Edit Collection Details Modal */}
      {isEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <Card className="w-full max-w-md border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] text-[#09090B] dark:text-[#171717] dark:text-white p-6 rounded-2xl space-y-4">
            <h3 className="text-base font-bold">Edit Collection</h3>
            <div className="space-y-3">
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Name" className="text-xs" />
              <Input value={editDesc} onChange={(e) => setEditDesc(e.target.value)} placeholder="Description" className="text-xs" />
              <Input value={editTags} onChange={(e) => setEditTags(e.target.value)} placeholder="Tags (comma-separated)" className="text-xs" />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsEditOpen(false)} className="h-8 px-3 text-xs">
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  try {
                    await updateMutation.mutateAsync({
                      id: col.id,
                      payload: {
                        name: editName.trim(),
                        description: editDesc.trim(),
                        tags: editTags.split(',').map((t) => t.trim()).filter(Boolean),
                      },
                    })
                    toast.success('Updated', 'Collection details saved.')
                    setIsEditOpen(false)
                  } catch (err: any) {
                    toast.error('Error', err?.response?.data?.detail || 'Update failed.')
                  }
                }}
                className="h-8 px-4 text-xs bg-zinc-900 dark:bg-white text-[#171717] dark:text-white dark:text-black border-0"
              >
                Save
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Document Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md p-3 sm:p-6 flex items-center justify-center">
          <div className="h-full w-full max-w-7xl rounded-2xl overflow-hidden border border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#171717]">
            <DocumentViewer filename={previewDoc} onClose={() => setPreviewDoc(null)} />
          </div>
        </div>
      )}
    </motion.div>
  )
}
