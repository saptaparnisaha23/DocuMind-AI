import { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Send, 
  Sparkles, 
  FileEdit, 
  GitCompare, 
  HelpCircle, 
  Brain, 
  GraduationCap, 
  Copy, 
  Check, 
  RotateCw, 
  ThumbsUp, 
  ThumbsDown, 
  FileText, 
  Plus, 
  Search,
  Loader2,
  Square,
  PanelRightOpen,
  PanelRightClose,
  Eye,
  GripVertical,
  FolderOpen,
  ArrowLeft
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useDocumentsList } from '@/api/documents'
import { useCollectionDetail } from '@/api/collections'
import { useSearchParams, useLocation, Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { askQuestionStream, loadChatHistory } from '@/api/chat'
import { uploadDocuments } from '@/api/documents'
import { useToast } from '@/components/ui/toast'
import { MarkdownRenderer } from '@/components/ui/markdown-renderer'
import { DocumentViewer } from '@/components/viewer/DocumentViewer'
import { UploadModal } from '@/components/documents/UploadModal'
import { useDocumentContext } from '@/context/DocumentContext'
import type { CitationSource } from '@/components/viewer/SourcePanel'

export interface ChatMessage {
  id: string
  sender: 'user' | 'ai'
  text: string
  timestamp: string
  sources?: CitationSource[]
  confidence?: number
  isLoading?: boolean
  copied?: boolean
  liked?: boolean
  disliked?: boolean
}

export interface DocumentContextItem {
  id: string
  name: string
  type: string
  selected: boolean
}

export default function NewChat() {
  const { toast } = useToast()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const { data: docsData, isLoading: isDocsLoading } = useDocumentsList()
  const paramCollectionId = searchParams.get('collection_id')
  const { data: collectionDetail } = useCollectionDetail(paramCollectionId || undefined)
  
  // File Upload Ref & State
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isUploadingFile, setIsUploadingFile] = useState(false)
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false)
  const initialPromptProcessedRef = useRef(false)

  // Session ID per conversation
  const paramSessionId = searchParams.get('session_id')
  const [sessionId, setSessionId] = useState(() => paramSessionId || `session_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`)

  const [promptText, setPromptText] = useState('')
  const [docSearchQuery, setDocSearchQuery] = useState('')
  const [contextDocs, setContextDocs] = useState<DocumentContextItem[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])

  // Handle direct file upload from OS file picker without navigating away
  const handleDirectFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    const fileList = Array.from(files)
    setIsUploadingFile(true)
    toast.info('Uploading', `Uploading ${fileList.length} document(s)...`)

    try {
      const res = await uploadDocuments(fileList)
      if (res.success) {
        toast.success('Upload Complete', res.message || `${fileList.length} document(s) uploaded successfully.`)
        // Refresh documents list in background
        queryClient.invalidateQueries({ queryKey: ['documents-list'] })

        // Immediately append newly uploaded files to contextDocs & select them
        setContextDocs((prev) => {
          const newItems: DocumentContextItem[] = fileList.map((f, idx) => ({
            id: `doc-new-${Date.now()}-${idx}`,
            name: f.name,
            type: f.name.split('.').pop()?.toUpperCase() || 'PDF',
            selected: true,
          }))
          return [...newItems, ...prev.filter((d) => !newItems.some((n) => n.name === d.name))]
        })
      } else {
        toast.error('Upload Failed', res.message || 'Unable to upload files.')
      }
    } catch (err: any) {
      toast.error('Upload Error', err?.message || 'Failed to upload document.')
    } finally {
      setIsUploadingFile(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  // Sync sessionId if URL searchParam changes or "+ New AI Session" is clicked
  const newSessionSignal = (location.state as { newSession?: number } | null)?.newSession
  useEffect(() => {
    if (newSessionSignal) {
      streamAbortRef.current?.abort()
      activeRequestIdRef.current = null
      isSubmittingRef.current = false
      setIsLoading(false)
      setPromptText('')
      setMessages([])
      setIsViewerOpen(false)
      setViewerSources([])
      setActiveSource(null)
      setSessionId(`session_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`)
      return
    }
    if (paramSessionId && paramSessionId !== sessionId) {
      setSessionId(paramSessionId)
    }
  }, [paramSessionId, newSessionSignal])

  // Load existing chat history from SQLite backend
  useEffect(() => {
    let isMounted = true
    loadChatHistory(sessionId).then((res) => {
      if (isMounted && res.success && res.messages && res.messages.length > 0) {
        const loadedMsgs: ChatMessage[] = res.messages.map((m, idx) => {
          let sources: CitationSource[] = []
          let text = m.content

          if (text.includes('||CITATIONS||')) {
            const parts = text.split('||CITATIONS||')
            text = parts[0]
            if (parts[1]) {
              try {
                const citeData = JSON.parse(parts[1].split('||DEBUG||')[0])
                sources = citeData.map((src: any) => ({
                  docName: (src.document || src.source || 'Document').replace(/^.*[\\/]/, ''),
                  page: Number(src.page) || 1,
                  chunkId: src.chunk_id,
                  matched_text: src.matched_text || (src.content ? src.content.slice(0, 200) : undefined),
                  snippet: src.content || src.preview,
                  confidence: src.confidence,
                  evidence_strength: src.evidence_strength,
                  rank: src.rank,
                }))
              } catch (e) {
                sources = []
              }
            }
          }

          return {
            id: `msg-${idx}-${Date.now()}`,
            sender: m.role.toLowerCase() === 'user' ? 'user' : 'ai',
            text: text,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            sources: sources
          }
        })
        setMessages(loadedMsgs)
        if (!paramCollectionId && res.documents && res.documents.length > 0) {
          selectAllDocs(res.documents)
        }
      } else if (isMounted && (!res.messages || res.messages.length === 0)) {
        setMessages((prev) => (prev.length > 0 ? prev : []))
      }
    }).catch(() => {})

    return () => { isMounted = false }
  }, [sessionId])

  // Auto-trigger message submission if prompt passed from Dashboard
  useEffect(() => {
    const promptParam = searchParams.get('prompt')
    const initialPrompt = location.state?.prompt || location.state?.initialPrompt || promptParam
    if (initialPrompt && !initialPromptProcessedRef.current) {
      initialPromptProcessedRef.current = true
      handleSendMessage(initialPrompt).then(() => {
        // Clear navigation state only AFTER the request finishes
        window.history.replaceState({}, document.title)
      })
    }
  }, [location.state, searchParams])

  // Document Viewer Split View State
  const [isViewerOpen, setIsViewerOpen] = useState(false)
  const [viewerDocName, setViewerDocName] = useState<string | null>(null)
  const [viewerTargetPage, setViewerTargetPage] = useState<number | undefined>(1)
  const [viewerHighlightText, setViewerHighlightText] = useState<string | undefined>(undefined)
  const [viewerSources, setViewerSources] = useState<CitationSource[]>([])
  const [activeSource, setActiveSource] = useState<CitationSource | null>(null)
  const [splitWidthPercent, setSplitWidthPercent] = useState<number>(45) // % width of Document Viewer on Desktop

  const isDraggingRef = useRef<boolean>(false)
  const chatContainerRef = useRef<HTMLDivElement>(null)
  const userScrolledUpRef = useRef<boolean>(false)
  const streamAbortRef = useRef<AbortController | null>(null)

  const isSubmittingRef = useRef<boolean>(false)

  const { selectedDocNames, toggleDocSelect, selectAllDocs, clearAllDocs, isDocSelected } = useDocumentContext()

  // Load uploaded documents from backend (scoped to collection if collection_id is active)
  useEffect(() => {
    if (paramCollectionId && collectionDetail) {
      const colFiles = (collectionDetail.documents || []).map((d) => d.filename)
      setContextDocs(
        colFiles.map((filename, idx) => {
          const ext = filename.split('.').pop()?.toUpperCase() || 'PDF'
          return {
            id: `col-doc-${idx}-${filename}`,
            name: filename,
            type: ext,
            selected: colFiles.length > 0 ? isDocSelected(filename) : false,
          }
        })
      )
      return
    }

    if (docsData?.documents && docsData.documents.length > 0) {
      // Auto-initialize selected documents if localStorage is empty
      try {
        const saved = localStorage.getItem('documind_selected_docs')
        if (!saved) {
          selectAllDocs(docsData.documents)
        }
      } catch {}

      setContextDocs(() => {
        return docsData.documents.map((filename, idx) => {
          const ext = filename.split('.').pop()?.toUpperCase() || 'PDF'
          return {
            id: `doc-${idx}-${filename}`,
            name: filename,
            type: ext,
            selected: isDocSelected(filename),
          }
        })
      })
    } else if (docsData) {
      setContextDocs([])
    }
  }, [paramCollectionId, collectionDetail, docsData?.documents, selectedDocNames])

  // When entering a collection workspace, ensure its docs are selected in context if none of them are selected
  useEffect(() => {
    if (!paramCollectionId || !collectionDetail) return
    const colFiles = (collectionDetail.documents || []).map((d) => d.filename)
    if (colFiles.length === 0) return
    const anySelected = colFiles.some((f) => isDocSelected(f))
    if (!anySelected) {
      selectAllDocs(colFiles)
    }
  }, [paramCollectionId, collectionDetail?.collection?.id])

  // Auto scroll chat to bottom only if user hasn't manually scrolled up
  useEffect(() => {
    if (chatContainerRef.current && !userScrolledUpRef.current) {
      chatContainerRef.current.scrollTo({
        top: chatContainerRef.current.scrollHeight,
        behavior: 'smooth',
      })
    }
  }, [messages, isLoading])

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort()
    }
  }, [])

  // Filter documents for search input
  const filteredDocs = useMemo(() => {
    if (!docSearchQuery.trim()) return contextDocs
    return contextDocs.filter(d => d.name.toLowerCase().includes(docSearchQuery.toLowerCase()))
  }, [contextDocs, docSearchQuery])

  const selectedDocsCount = contextDocs.filter(d => isDocSelected(d.name)).length

  const handleToggleDocSelect = (id: string) => {
    const doc = contextDocs.find(d => d.id === id)
    if (doc) {
      toggleDocSelect(doc.name)
    }
  }

  const handleSelectAll = () => {
    selectAllDocs(contextDocs.map(d => d.name))
  }

  const handleClearSelection = () => {
    clearAllDocs()
  }

  // Interactive Citation Click Handler
  const handleOpenCitation = (src: CitationSource, allSources?: CitationSource[]) => {
    setViewerDocName(src.docName)
    setViewerTargetPage(src.page)
    setViewerHighlightText(src.matched_text || src.snippet)
    setActiveSource(src)
    if (allSources && allSources.length > 0) {
      setViewerSources(allSources)
    } else if (viewerSources.length === 0) {
      setViewerSources([src])
    }
    setIsViewerOpen(true)
  }

  // Open Document from Context Explorer
  const handleOpenDocumentFromContext = (docName: string) => {
    setViewerDocName(docName)
    setViewerTargetPage(1)
    setViewerHighlightText(undefined)
    setActiveSource(null)
    setIsViewerOpen(true)
  }

  // Handle Send Message
  const activeRequestIdRef = useRef<string | null>(null)
  const msgSeqRef = useRef<number>(0)

  const handleSendMessage = async (textToSend?: string) => {
    const query = textToSend || promptText
    if (!query.trim() || isLoading || isSubmittingRef.current) return

    isSubmittingRef.current = true
    msgSeqRef.current += 1
    const seq = msgSeqRef.current
    const requestId = `req-${Date.now()}-${seq}`
    activeRequestIdRef.current = requestId

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}-${seq}`,
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }

    const loadingAiId = `ai-${Date.now()}-${seq}`
    const loadingAiMsg: ChatMessage = {
      id: loadingAiId,
      sender: 'ai',
      text: 'Thinking...',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isLoading: true
    }

    setMessages(prev => [...prev, userMsg, loadingAiMsg])
    setPromptText('')
    setIsLoading(true)
    userScrolledUpRef.current = false

    // Determine target document filter
    const selectedDocsList = contextDocs.filter(d => isDocSelected(d.name)).map(d => d.name)
    const documentFilter = selectedDocsList.length === 1 ? selectedDocsList[0] : null

    streamAbortRef.current?.abort()
    const abortController = new AbortController()
    streamAbortRef.current = abortController

    try {
      let streamedText = ''
      let receivedDone = false

      await askQuestionStream(
        {
          session_id: sessionId,
          question: query,
          document: documentFilter,
          documents: selectedDocsList,
          collection_id: paramCollectionId || undefined,
          request_id: requestId,
        },
        {
          onToken: (delta) => {
            if (activeRequestIdRef.current !== requestId) return
            streamedText += delta
            setMessages(prev =>
              prev.map(m =>
                m.id === loadingAiId
                  ? { ...m, text: streamedText, isLoading: false }
                  : m
              )
            )
          },
          onDone: (payload) => {
            if (activeRequestIdRef.current !== requestId) return
            receivedDone = true
            const aiSources: CitationSource[] = (payload.sources || []).map((src: any) => ({
              docName: (src.document_name || src.document || src.source || 'Document').replace(/^.*[\\/]/, ''),
              page: Number(src.page_number || src.page) || 1,
              chunk: src.chunk,
              section_heading: src.section_heading,
              matched_text: src.matched_text || (src.content ? src.content.slice(0, 200) : undefined),
              snippet: src.content || src.chunk_text || src.text || src.preview || undefined,
              confidence: src.confidence,
              similarity: src.similarity,
              retrieval_relevance: src.retrieval_relevance,
              source_match: src.source_match,
              source_match_pct: src.source_match_pct,
              match_type: src.match_type,
              evidence_strength: src.evidence_strength,
              rank: src.rank,
            }))

            const finalAnswer = payload.answer || streamedText || ''
            if (finalAnswer.toLowerCase().includes('could not be found')) {
              queryClient.invalidateQueries({ queryKey: ['documents'] })
            }
            setMessages(prev =>
              prev.map(m =>
                m.id === loadingAiId
                  ? {
                      ...m,
                      text: payload.answer || streamedText || 'No answer was generated.',
                      isLoading: false,
                      sources: aiSources,
                      confidence: payload.confidence,
                    }
                  : m
              )
            )
            queryClient.invalidateQueries({ queryKey: ['chat-sessions'] })
            if (paramCollectionId) {
              queryClient.invalidateQueries({ queryKey: ['collection-detail', paramCollectionId] })
            }

            // Keep viewer synced strictly to the current message's citations; clear stale sources on non-cited replies
            if (aiSources.length > 0) {
              setViewerSources(aiSources)
              if (isViewerOpen) {
                handleOpenCitation(aiSources[0], aiSources)
              }
            } else {
              setViewerSources([])
            }
          },
          onError: (errMsg) => {
            if (activeRequestIdRef.current !== requestId) return
            receivedDone = true
            toast.error('AI Error', errMsg)
            setMessages(prev =>
              prev.map(m =>
                m.id === loadingAiId
                  ? {
                      ...m,
                      text: streamedText
                        ? `${streamedText}\n\n---\n\n**Response Interrupted:** ${errMsg} Please click Regenerate to retry.`
                        : `**Error:** ${errMsg}`,
                      isLoading: false,
                    }
                  : m
              )
            )
          },
        },
        abortController.signal
      )

      if (!receivedDone && !abortController.signal.aborted && activeRequestIdRef.current === requestId) {
        setMessages(prev =>
          prev.map(m =>
            m.id === loadingAiId
              ? {
                  ...m,
                  text: streamedText
                    ? `${streamedText}\n\n---\n\n**Response Interrupted:** Stream ended before completion. Please click Regenerate to retry.`
                    : '**Error:** Stream ended before a response was received. Please retry.',
                  isLoading: false,
                }
              : m
          )
        )
      }
    } catch (err: any) {
      const errorMsg = err?.message || 'Network error connecting to backend.'
      toast.error('Backend Error', errorMsg)

      const errorAiMsg: ChatMessage = {
        id: `ai-err-${Date.now()}`,
        sender: 'ai',
        text: `⚠️ **Error retrieving answer**: ${errorMsg}\n\nPlease verify backend connectivity.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
      setMessages(prev => prev.map(m => m.id === loadingAiId ? errorAiMsg : m))
    } finally {
      setIsLoading(false)
      isSubmittingRef.current = false
    }
  }

  const handleCopyMessage = (id: string, text: string) => {
    navigator.clipboard.writeText(text)
    toast.info('Copied', 'Message text copied.')
    setMessages(prev => prev.map(m => m.id === id ? { ...m, copied: true } : m))
    setTimeout(() => {
      setMessages(prev => prev.map(m => m.id === id ? { ...m, copied: false } : m))
    }, 2000)
  }

  const handleRegenerate = (msgIndex: number) => {
    for (let i = msgIndex - 1; i >= 0; i--) {
      if (messages[i].sender === 'user') {
        handleSendMessage(messages[i].text)
        break
      }
    }
  }

  const handleToggleLike = (id: string) => {
    setMessages(prev => prev.map(m => m.id === id ? { ...m, liked: !m.liked, disliked: false } : m))
  }

  const handleToggleDislike = (id: string) => {
    setMessages(prev => prev.map(m => m.id === id ? { ...m, disliked: !m.disliked, liked: false } : m))
  }

  // Draggable Split Divider Handlers
  const handleMouseDownResizer = (e: React.MouseEvent) => {
    e.preventDefault()
    isDraggingRef.current = true
    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)
  }

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDraggingRef.current) return
    const containerWidth = window.innerWidth
    const rightPercent = ((containerWidth - e.clientX) / containerWidth) * 100
    if (rightPercent >= 25 && rightPercent <= 70) {
      setSplitWidthPercent(rightPercent)
    }
  }, [])

  const handleMouseUp = useCallback(() => {
    isDraggingRef.current = false
    document.removeEventListener('mousemove', handleMouseMove)
    document.removeEventListener('mouseup', handleMouseUp)
  }, [handleMouseMove])

  const suggestionChips = [
    { label: 'Summarize', icon: FileEdit, text: 'Summarize the core takeaways of selected documents' },
    { label: 'Compare', icon: GitCompare, text: 'Compare key differences and contrasting concepts' },
    { label: 'Generate Quiz', icon: GraduationCap, text: 'Generate a 5-question quiz based on the context' },
    { label: 'Flashcards', icon: Sparkles, text: 'Create flashcards with core definitions' },
    { label: 'Explain Simply', icon: HelpCircle, text: 'Explain the main concepts in simple terms' },
    { label: 'Key Topics', icon: Brain, text: 'Extract structural topics and sub-bullet summary' },
  ]

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="h-[calc(100vh-4.5rem)] flex min-h-0 text-[#171717] dark:text-white overflow-hidden bg-white dark:bg-[#171717] relative"
    >
      {/* 1. CONTEXT PANEL (Cursor File Explorer Style Sidebar) */}
      <div className="w-64 xl:w-72 h-full flex flex-col bg-[#F8FAFC] dark:bg-[#171717] border-r border-[#E5E7EB] dark:border-[#383838] p-3 shrink-0 overflow-hidden shadow-xs hidden lg:flex select-none">
        {/* Context Title & Quick Selection Controls */}
        <div className="space-y-2.5 pb-3 border-b border-[#E5E7EB] dark:border-[#383838] shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#171717] dark:text-white tracking-tight">
              Context ({selectedDocsCount})
            </span>
            <div className="flex items-center gap-2 text-[11px] text-[#64748B] dark:text-[#C0C0C0]">
              <button onClick={handleSelectAll} className="hover:text-[#171717] dark:text-white transition-colors">Select All</button>
              <span>•</span>
              <button onClick={handleClearSelection} className="hover:text-[#171717] dark:text-white transition-colors">Clear</button>
            </div>
          </div>

          {/* Search Documents Input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#C0C0C0] pointer-events-none" />
            <input
              type="text"
              value={docSearchQuery}
              onChange={(e) => setDocSearchQuery(e.target.value)}
              placeholder="Search documents..."
              className="w-full bg-[#F8FAFC] dark:bg-[#242424] border border-[#E5E7EB] dark:border-[#383838] rounded-lg py-1.5 pl-8 pr-2.5 text-xs text-[#171717] dark:text-white placeholder:text-[#64748B] dark:text-[#C0C0C0] focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
        </div>

        {/* Compact File Explorer List */}
        <div className="flex-1 overflow-y-auto py-2 space-y-1 scrollbar-thin">
          {isDocsLoading ? (
            <div className="p-4 text-center text-xs text-[#64748B] dark:text-[#C0C0C0] flex items-center justify-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#171717] dark:text-white" />
              <span>Loading documents...</span>
            </div>
          ) : filteredDocs.length === 0 ? (
            <div className="p-4 text-center text-xs text-[#64748B]">
              No matching documents.
            </div>
          ) : (
            filteredDocs.map((doc) => (
              <div
                key={doc.id}
                className={cn(
                  "group px-2.5 py-1.5 rounded-lg text-xs transition-colors flex items-center justify-between select-none",
                  doc.selected
                    ? "bg-[#EFF6FF] dark:bg-[#172B45] text-[#171717] dark:text-white font-medium"
                    : "text-[#64748B] dark:text-[#C0C0C0] hover:bg-[#F8FAFC] dark:hover:bg-[#242424] hover:text-[#171717] dark:hover:text-white"
                )}
              >
                <div 
                  onClick={() => handleToggleDocSelect(doc.id)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 pr-1 cursor-pointer"
                >
                  {doc.selected ? (
                    <div className="w-3.5 h-3.5 rounded bg-[#171717] text-white dark:bg-white dark:text-[#171717] flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </div>
                  ) : (
                    <Square className="w-3.5 h-3.5 text-[#64748B] dark:text-[#C0C0C0] shrink-0 group-hover:text-neutral-400" />
                  )}
                  <span className="truncate text-xs font-normal" title={doc.name}>
                    {doc.name}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => handleOpenDocumentFromContext(doc.name)}
                    className="p-1 rounded text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:text-white hover:bg-[#E5E7EB] dark:bg-[#242424] transition-colors"
                    title="Preview Document"
                  >
                    <Eye className="w-3 h-3" />
                  </button>
                  <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#EFF6FF] dark:bg-[#172B45] text-[#3B82F6] font-medium">
                    {doc.type}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Bottom Button: + Add Documents (Opens Shared Upload Modal & Native Picker) */}
        <div className="pt-2.5 border-t border-[#E5E7EB] dark:border-[#383838] shrink-0">
          <UploadModal
            isOpen={isUploadModalOpen}
            onClose={() => setIsUploadModalOpen(false)}
          />
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleDirectFileUpload}
            multiple
            accept=".pdf,.docx,.pptx,.txt,.md"
            className="hidden"
          />
          <Button
            onClick={() => setIsUploadModalOpen(true)}
            disabled={isUploadingFile}
            variant="secondary"
            size="default"
            className="w-full text-xs font-medium flex items-center justify-center gap-2 cursor-pointer"
          >
            {isUploadingFile ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Uploading...</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Add Documents</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* 2. PRIMARY CHAT WORKSPACE AREA */}
      <div 
        style={{ width: isViewerOpen ? `calc(100% - ${splitWidthPercent}%)` : '100%' }}
        className="flex-1 flex flex-col min-w-0 bg-[#F8FAFC] dark:bg-[#171717] p-4 sm:p-6 overflow-hidden transition-all duration-75"
      >
        {/* Top Header Bar inside Chat Workspace */}
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E5E7EB] dark:border-[#383838] shrink-0 gap-3 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-[#171717] dark:text-white shrink-0" />
            <h2 className="text-sm font-semibold text-[#171717] dark:text-white tracking-tight shrink-0">AI Chat Workspace</h2>
            {paramCollectionId && (
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#F1F5F9] dark:bg-[#242424] border border-[#303030] text-xs font-medium text-[#171717] dark:text-white truncate max-w-[220px]">
                  <FolderOpen className="w-3 h-3 text-[#64748B] dark:text-[#C0C0C0] shrink-0" />
                  <span className="truncate">Collection: {collectionDetail?.collection?.name || 'Scoped'}</span>
                </span>
                <Link
                  to={`/collections/${paramCollectionId}`}
                  className="inline-flex items-center gap-1 text-xs text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:text-white transition-colors shrink-0"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>Back to Collection</span>
                </Link>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsViewerOpen(!isViewerOpen)}
              className={cn(
                "h-7 text-xs border-[#E5E7EB] dark:border-[#383838] flex items-center gap-1.5 rounded-xl transition-colors",
                isViewerOpen ? "bg-[#171717] text-white hover:bg-[#262626] dark:bg-white dark:text-[#171717] dark:hover:bg-[#E2E8F0]" : "bg-[#F8FAFC] dark:bg-[#242424] text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:text-white"
              )}
            >
              {isViewerOpen ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
              <span>{isViewerOpen ? 'Close Viewer' : 'Open Document Viewer'}</span>
            </Button>
          </div>
        </div>

        {/* Scrollable Message List */}
        <div
          ref={chatContainerRef}
          onScroll={() => {
            const el = chatContainerRef.current
            if (!el) return
            const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
            userScrolledUpRef.current = distanceFromBottom > 80
          }}
          className="flex-1 overflow-y-auto space-y-8 pr-3 scrollbar-thin scroll-smooth"
        >
          {messages.length === 0 ? (
            /* HERO EMPTY STATE */
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4 my-auto select-none">
              <div className="w-16 h-16 rounded-2xl bg-[#F8FAFC] dark:bg-[#242424] border border-[#E5E7EB] dark:border-[#383838] flex items-center justify-center text-[#171717] dark:text-white shadow-lg">
                <Sparkles className="w-7 h-7 text-[#171717] dark:text-white" />
              </div>
              <div className="space-y-2 max-w-md">
                <h3 className="text-xl sm:text-2xl font-bold text-[#171717] dark:text-white tracking-tight">Ask anything</h3>
                <p className="text-sm text-[#64748B] dark:text-[#C0C0C0] leading-relaxed">
                  Grounded AI answer synthesis across your selected {selectedDocsCount} document(s).
                </p>
              </div>
            </div>
          ) : (
            /* MESSAGES TRAJECTORY */
            messages.map((msg, index) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.15 }}
                className={cn(
                  "flex flex-col group",
                  msg.sender === 'user'
                    ? "ml-auto items-end max-w-[65%]"
                    : "mr-auto items-start max-w-[75%]"
                )}
              >
                {/* User Message Bubble */}
                {msg.sender === 'user' ? (
                  <div className="bg-[#171717] dark:bg-[#242424] text-white rounded-xl rounded-tr-xs p-4 text-sm sm:text-[15px] leading-relaxed select-text space-y-1.5">
                    <div className="whitespace-pre-wrap font-sans text-white font-normal">
                      {msg.text}
                    </div>
                    <div className="text-[11px] text-white/65 text-right font-mono">
                      {msg.timestamp}
                    </div>
                  </div>
                ) : (
                  /* AI Message Bubble */
                  <div className="bg-white dark:bg-[#242424] border border-[#E5E7EB] dark:border-[#383838] text-[#171717] dark:text-[#F5F5F5] rounded-xl rounded-tl-xs p-5 space-y-4 w-full relative group">
                    {/* AI Header Badge */}
                    <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB] dark:border-[#383838]">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#3B82F6]">
                        <Sparkles className="w-3.5 h-3.5 text-[#3B82F6]" />
                        <span>DocuMind AI</span>
                      </div>
                      <div className="text-[11px] text-[#667386] font-mono">
                        {msg.timestamp}
                      </div>
                    </div>

                    {/* Response Text */}
                    {msg.isLoading ? (
                      <div className="flex items-center gap-3 text-sm text-[#52525B] dark:text-[#9AA6B5] py-1">
                        <Loader2 className="w-4 h-4 animate-spin text-[#8B7CF6]" />
                        <span className="font-medium text-[#18181B] dark:text-[#F5F7FA]">Thinking & synthesizing grounded answer...</span>
                      </div>
                    ) : (
                      <MarkdownRenderer 
                        content={msg.text} 
                        sources={msg.sources}
                        onCitationClick={(src) => {
                          if (src) {
                            handleOpenCitation(src, msg.sources)
                          } else if (msg.sources && msg.sources.length > 0) {
                            handleOpenCitation(msg.sources[0], msg.sources)
                          }
                        }}
                      />
                    )}

                    {/* SOURCE CITATIONS BOX (Only rendered when actual citations exist) */}
                    {Boolean(msg.sources && msg.sources.length > 0) && (
                      <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#383838] space-y-2.5">
                        <div className="flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-[#3B82F6] dark:text-[#60A5FA]" />
                          <span className="text-[11px] font-bold text-[#171717] dark:text-[#F5F5F5] uppercase tracking-wider">
                            Sources & Citations
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {msg.sources!.map((src: CitationSource, idx: number) => (
                            <button
                              key={idx}
                              onClick={() => handleOpenCitation(src, msg.sources)}
                              className="text-xs px-3 py-1.5 rounded-xl bg-[#F8FAFC] dark:bg-[#1E1E1E] hover:bg-[#EFF6FF] dark:hover:bg-[#172B45] border border-[#E5E7EB] dark:border-[#383838] text-[#171717] dark:text-[#F5F5F5] transition-all flex items-center gap-2 font-medium shadow-xs cursor-pointer"
                            >
                              <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#171717] dark:bg-[#3B82F6] text-white font-mono text-[10px] font-bold shrink-0">
                                {src.rank ?? idx + 1}
                              </span>
                              <span className="truncate max-w-[160px] font-medium">{src.docName}</span>
                              <span className="text-[10px] font-mono text-[#64748B] dark:text-[#C0C0C0] bg-white dark:bg-[#171717] px-1.5 py-0.5 rounded border border-[#E5E7EB] dark:border-[#383838]">
                                Page {src.page}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* ACTIONS BAR (BOTTOM RIGHT) */}
                    <div className="flex items-center justify-between pt-3 border-t border-[#E5E7EB] dark:border-[#383838]/50 text-xs text-[#64748B] dark:text-[#C0C0C0]">
                      <span className="text-[11px] font-mono">{msg.timestamp}</span>

                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                        <button
                          onClick={() => handleCopyMessage(msg.id, msg.text)}
                          className="p-1.5 text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:text-white hover:bg-[#F1F5F9] dark:bg-[#242424] rounded-lg transition-colors"
                          title="Copy Response"
                        >
                          {msg.copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          onClick={() => handleRegenerate(index)}
                          disabled={isLoading}
                          className="p-1.5 text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:text-white hover:bg-[#F1F5F9] dark:bg-[#242424] rounded-lg transition-colors disabled:opacity-40"
                          title="Regenerate"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleToggleLike(msg.id)}
                          className={cn("p-1.5 rounded-lg transition-colors", msg.liked ? "text-[#171717] dark:text-white bg-[#F1F5F9] dark:bg-[#242424]" : "text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:text-white hover:bg-[#F1F5F9] dark:bg-[#242424]")}
                          title="Thumbs Up"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleToggleDislike(msg.id)}
                          className={cn("p-1.5 rounded-lg transition-colors", msg.disliked ? "text-red-400 bg-red-500/10" : "text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:text-white hover:bg-[#F1F5F9] dark:bg-[#242424]")}
                          title="Thumbs Down"
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            ))
          )}

          {/* THINKING BUBBLE */}
          {isLoading && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col max-w-3xl mr-auto items-start"
            >
              <div className="bg-[#EFF6FF] dark:bg-[#172B45] border border-[#293241] text-neutral-300 rounded-2xl rounded-tl-xs p-5 text-sm flex items-center gap-3 shadow-md">
                <Loader2 className="w-4 h-4 animate-spin text-[#8B7CF6]" />
                <span className="text-[#8B7CF6] font-medium text-xs">Synthesizing grounded answer with citations...</span>
              </div>
            </motion.div>
          )}
        </div>

        {/* 3. INPUT BAR & MONOCHROME CHIPS */}
        <div className="pt-3.5 border-t border-[#E5E7EB] dark:border-[#383838] space-y-3 shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleSendMessage()
            }}
            className="relative rounded-2xl border border-[#E5E7EB] dark:border-[#383838] bg-[#F8FAFC] dark:bg-[#242424] py-3 px-4 pl-5 flex items-center gap-3 focus-within:border-[#404040] focus-within:ring-1 focus-within:ring-white/20 transition-all min-h-[54px]"
          >
            <input
              type="text"
              enterKeyHint="send"
              value={promptText}
              disabled={isLoading}
              onChange={(e) => setPromptText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  handleSendMessage()
                }
              }}
              placeholder="Ask a question about your selected documents..."
              className="w-full bg-transparent text-base text-[#171717] dark:text-white placeholder:text-[15px] placeholder:text-[#64748B] dark:text-[#C0C0C0] focus:outline-none disabled:opacity-50 font-normal"
            />
            <button
              type="submit"
              disabled={isLoading || !promptText.trim()}
              className="h-9 w-9 bg-[#3B82F6] hover:bg-[#2563EB] text-[#171717] dark:text-white rounded-xl flex items-center justify-center shrink-0 disabled:opacity-30 transition-all shadow-xs cursor-pointer"
              title="Send Message"
            >
              <Send className="w-4 h-4 text-[#171717] dark:text-white stroke-[2.5]" />
            </button>
          </form>

          {/* Quick Action Chips */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {suggestionChips.map((chip) => (
              <button
                key={chip.label}
                disabled={isLoading}
                onClick={() => setPromptText(chip.text)}
                className="text-xs sm:text-sm px-3 py-1.5 rounded-full bg-[#F8FAFC] dark:bg-[#242424] hover:bg-white hover:text-black border border-[#E5E7EB] dark:border-[#383838] text-[#64748B] dark:text-[#C0C0C0] transition-all flex items-center gap-1.5 disabled:opacity-40 font-medium"
              >
                <chip.icon className="w-3.5 h-3.5 shrink-0" />
                <span>{chip.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3. RESIZER DRAGGER HANDLE (DESKTOP) */}
      {isViewerOpen && (
        <div
          onMouseDown={handleMouseDownResizer}
          className="hidden lg:flex w-2 bg-[#F8FAFC] dark:bg-[#242424] hover:bg-[#333333] border-x border-[#E5E7EB] dark:border-[#383838] cursor-col-resize items-center justify-center transition-colors shrink-0 z-20 group"
          title="Drag to resize split panels"
        >
          <GripVertical className="w-3 h-3 text-[#64748B] dark:text-[#C0C0C0] group-hover:text-[#171717] dark:text-white" />
        </div>
      )}

      {/* 4. DOCUMENT VIEWER SPLIT PANEL (DESKTOP) */}
      {isViewerOpen && (
        <div 
          style={{ width: `${splitWidthPercent}%` }}
          className="hidden lg:block h-full shrink-0 overflow-hidden z-10"
        >
          <DocumentViewer
            filename={viewerDocName}
            targetPage={viewerTargetPage}
            highlightText={viewerHighlightText}
            sources={viewerSources}
            activeSource={activeSource}
            onSelectDocument={(name: string | null) => setViewerDocName(name)}
            onSelectSource={(src: CitationSource) => {
              setViewerDocName(src.docName)
              setViewerTargetPage(src.page)
              setViewerHighlightText(src.matched_text || src.snippet)
              setActiveSource(src)
            }}
            onClose={() => setIsViewerOpen(false)}
          />
        </div>
      )}

      {/* 5. FULLSCREEN OVERLAY DOCUMENT VIEWER (MOBILE & TABLET) */}
      <AnimatePresence>
        {isViewerOpen && (
          <div className="block lg:hidden fixed inset-0 z-50 bg-black/90 backdrop-blur-md p-2">
            <div className="h-full w-full rounded-2xl overflow-hidden border border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#171717]">
              <DocumentViewer
                filename={viewerDocName}
                targetPage={viewerTargetPage}
                highlightText={viewerHighlightText}
                sources={viewerSources}
                activeSource={activeSource}
                onSelectDocument={(name: string | null) => setViewerDocName(name)}
                onSelectSource={(src: CitationSource) => {
                  setViewerDocName(src.docName)
                  setViewerTargetPage(src.page)
                  setViewerHighlightText(src.matched_text || src.snippet)
                  setActiveSource(src)
                }}
                onClose={() => setIsViewerOpen(false)}
              />
            </div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
