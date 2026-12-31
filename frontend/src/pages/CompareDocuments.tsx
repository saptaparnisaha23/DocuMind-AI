import { useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  GitCompare,
  Plus,
  ArrowRightLeft,
  Sparkles,
  FileText,
  UploadCloud,
  Search,
  Check,
  X,
  Loader2,
  RefreshCw
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MarkdownRenderer } from '@/components/ui/markdown-renderer'
import { useToast } from '@/components/ui/toast'
import { UploadModal } from '@/components/documents/UploadModal'
import { DocumentViewer } from '@/components/viewer/DocumentViewer'
import type { CitationSource } from '@/components/viewer/SourcePanel'
import { useDocumentsList } from '@/api/documents'
import { askQuestion, type SourceChunk } from '@/api/chat'

type SlotTarget = 'A' | 'B'
type ComparisonMode =
  | 'comprehensive'
  | 'similarities_differences'
  | 'contradictions'
  | 'research_deep'
  | 'version_comparison'

interface ComparisonResult {
  answer: string
  sources: SourceChunk[]
  responseTime?: string
  modeLabel?: string
}

const COMPARISON_MODES: Array<{
  value: ComparisonMode
  label: string
  description: string
  defaultQuestion: string
}> = [
  {
    value: 'comprehensive',
    label: 'Comprehensive Comparison',
    description: 'Overall comparison of subject, similarities, differences, and unique points.',
    defaultQuestion: 'Provide a comprehensive, evidence-based comparison of these documents.',
  },
  {
    value: 'similarities_differences',
    label: 'Similarities & Differences',
    description: 'Focuses strictly on shared concepts, meaningful differences, and unique findings.',
    defaultQuestion: 'Compare the similarities, meaningful differences, and unique information across these documents.',
  },
  {
    value: 'contradictions',
    label: 'Contradiction Analysis',
    description: 'Detects conflicting claims, numbers, dates, or policies with exact evidence.',
    defaultQuestion: 'Analyze these documents for conflicting claims, inconsistent values, or contradictions.',
  },
  {
    value: 'research_deep',
    label: 'Research & Deep Analysis',
    description: 'Connects arguments, themes, supporting/opposing evidence, and gaps across sources.',
    defaultQuestion: 'Perform a deep cross-document research analysis connecting themes, evidence, and limitations.',
  },
  {
    value: 'version_comparison',
    label: 'Version Comparison',
    description: 'Identifies additions, deletions, and substantive modifications between versions.',
    defaultQuestion: 'Compare these documents as versions and identify additions, deletions, and modified statements.',
  },
]

export default function CompareDocuments() {
  const { toast } = useToast()
  const { data: docsData, isLoading: isLoadingDocs, refetch: refetchDocs } = useDocumentsList()

  const [docA, setDocA] = useState<string | null>(null)
  const [docB, setDocB] = useState<string | null>(null)
  const [pickerSlot, setPickerSlot] = useState<SlotTarget | null>(null)
  const [uploadTargetSlot, setUploadTargetSlot] = useState<SlotTarget | null>(null)
  const [isUploadOpen, setIsUploadOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>('comprehensive')
  const [customPrompt, setCustomPrompt] = useState('')
  const [isComparing, setIsComparing] = useState(false)
  const [result, setResult] = useState<ComparisonResult | null>(null)
  const [isViewerOpen, setIsViewerOpen] = useState(false)
  const [viewerDocName, setViewerDocName] = useState<string | null>(null)
  const [viewerTargetPage, setViewerTargetPage] = useState<number>(1)
  const [viewerHighlightText, setViewerHighlightText] = useState<string | undefined>(undefined)

  const mappedSources: CitationSource[] = useMemo(() => {
    if (!result?.sources) return []
    return result.sources.map((src: any, idx) => ({
      rank: idx + 1,
      docName: src.document_name || src.document || src.source || 'Document',
      page: Number(src.page_number ?? src.page ?? 1) || 1,
      chunk: src.chunk ?? 1,
      snippet: src.matched_text || src.chunk_text || src.content || src.text || '',
      matched_text: src.matched_text,
      confidence: src.confidence,
      similarity: src.similarity,
      section_heading: src.section_heading,
    }))
  }, [result])

  const openCitationInViewer = (src: CitationSource) => {
    setViewerDocName(src.docName)
    setViewerTargetPage(src.page || 1)
    setViewerHighlightText(src.matched_text || src.snippet)
    setIsViewerOpen(true)
  }

  const documents = useMemo(() => docsData?.documents ?? [], [docsData])

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return documents
    return documents.filter((name) => name.toLowerCase().includes(q))
  }, [documents, searchQuery])

  const openPicker = (slot: SlotTarget) => {
    setSearchQuery('')
    setPickerSlot(slot)
  }

  const openUploadForSlot = (slot: SlotTarget | null) => {
    setPickerSlot(null)
    setUploadTargetSlot(slot)
    setIsUploadOpen(true)
  }

  const handleSelectDocument = (filename: string) => {
    if (pickerSlot === 'A') {
      if (docB === filename) {
        toast.info('Already Selected', 'Please choose a different document from File B.')
        return
      }
      setDocA(filename)
    } else if (pickerSlot === 'B') {
      if (docA === filename) {
        toast.info('Already Selected', 'Please choose a different document from File A.')
        return
      }
      setDocB(filename)
    }
    setResult(null)
    setPickerSlot(null)
  }

  const handleUploadSuccess = (uploadedNames: string[]) => {
    if (uploadedNames.length > 0) {
      if (uploadTargetSlot === 'A') {
        setDocA(uploadedNames[0])
        if (uploadedNames[1] && !docB) setDocB(uploadedNames[1])
      } else if (uploadTargetSlot === 'B') {
        setDocB(uploadedNames[0])
      } else if (uploadedNames.length >= 2) {
        setDocA(uploadedNames[0])
        setDocB(uploadedNames[1])
      } else if (!docA) {
        setDocA(uploadedNames[0])
      } else if (!docB && uploadedNames[0] !== docA) {
        setDocB(uploadedNames[0])
      } else if (uploadedNames[0] !== docA) {
        setDocB(uploadedNames[0])
      }
      setResult(null)
    }
    setUploadTargetSlot(null)
    void refetchDocs()
  }

  const handleNewComparison = () => {
    setDocA(null)
    setDocB(null)
    setCustomPrompt('')
    setResult(null)
  }

  const handleRunComparison = async () => {
    if (!docA || !docB) {
      openPicker(!docA ? 'A' : 'B')
      return
    }

    setIsComparing(true)
    setResult(null)
    try {
      const selectedMode = COMPARISON_MODES.find((m) => m.value === comparisonMode) || COMPARISON_MODES[0]
      const focus = customPrompt.trim()
      const questionText = focus
        ? `${selectedMode.defaultQuestion} Specific focus: ${focus}`
        : selectedMode.defaultQuestion

      const res = await askQuestion({
        session_id: `compare_${comparisonMode}_${Date.now()}`,
        question: `${questionText} (Comparing "${docA}" and "${docB}")`,
        documents: [docA, docB],
        analysis_mode: comparisonMode,
      })

      const nextSources = res.data?.sources || []
      setResult({
        answer: res.data?.answer || 'No comparison output generated.',
        sources: nextSources,
        responseTime: res.response_time,
        modeLabel: selectedMode.label,
      })
      if (isViewerOpen && nextSources.length > 0) {
        const first: any = nextSources[0]
        openCitationInViewer({
          rank: 1,
          docName: first.document_name || first.document || first.source || 'Document',
          page: Number(first.page_number ?? first.page ?? 1) || 1,
          chunk: first.chunk ?? 1,
          snippet: first.matched_text || first.chunk_text || first.content || first.text || '',
          matched_text: first.matched_text,
        })
      }
    } catch (err: any) {
      toast.error('Comparison Failed', err?.message || 'Unable to compare the selected documents.')
    } finally {
      setIsComparing(false)
    }
  }

  const renderSlotCard = (slot: SlotTarget, selectedDoc: string | null, title: string, subtitle: string) => (
    <Card className="border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] border-dashed rounded-2xl">
      <CardContent className="p-6 flex flex-col items-center justify-center text-center min-h-[180px] space-y-3">
        <div className="w-10 h-10 rounded-2xl bg-[#F1F5F9] dark:bg-[#242424] border border-[#E5E7EB] dark:border-[#383838] flex items-center justify-center text-[#64748B] dark:text-[#C0C0C0]">
          <FileText className="w-5 h-5" />
        </div>
        {selectedDoc ? (
          <>
            <div className="space-y-1 max-w-full px-2">
              <p className="text-[11px] uppercase tracking-wider text-[#64748B] dark:text-[#C0C0C0]">
                {slot === 'A' ? 'Primary Document (File A)' : 'Comparison Target (File B)'}
              </p>
              <p className="text-xs font-semibold text-[#171717] dark:text-white break-all">{selectedDoc}</p>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" className="h-8 text-xs font-medium" onClick={() => openPicker(slot)}>
                Change Document
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-8 px-2.5 text-xs text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:text-white"
                onClick={() => {
                  if (slot === 'A') setDocA(null)
                  else setDocB(null)
                  setResult(null)
                }}
              >
                <X className="w-3.5 h-3.5" />
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#171717] dark:text-white">{title}</p>
              <p className="text-[11px] text-[#64748B] dark:text-[#C0C0C0]">{subtitle}</p>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" className="h-8 text-xs font-medium" onClick={() => openPicker(slot)}>
                Select Document
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-8 text-xs font-medium text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:text-white border border-[#E5E7EB] dark:border-[#383838]"
                onClick={() => openUploadForSlot(slot)}
              >
                <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                Upload
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )

  return (
    <div className="flex h-[calc(100vh-5.5rem)] gap-4 overflow-hidden">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="flex-1 overflow-y-auto pr-1 space-y-6 pb-12 text-[#171717] dark:text-white"
      >
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-[#E5E7EB] dark:border-[#383838] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] dark:bg-[#172B45] text-[#171717] dark:text-white flex items-center justify-center border border-[#E5E7EB] dark:border-[#383838]">
              <GitCompare className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-[#171717] dark:text-white">Analyze & Compare</h1>
          </div>
          <p className="text-xs text-[#64748B] dark:text-[#C0C0C0]">
            Perform side-by-side comparative analysis, delta extraction, and key topic contrasts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => openUploadForSlot(null)}
            className="h-9 px-3.5 text-xs font-medium rounded-xl flex items-center gap-2 border border-[#E5E7EB] dark:border-[#383838]"
          >
            <UploadCloud className="w-4 h-4" />
            <span>Upload Document</span>
          </Button>
          <Button
            onClick={handleNewComparison}
            className="h-9 px-4 text-xs font-semibold bg-[#171717] text-white hover:bg-[#262626] dark:bg-[#242424] dark:text-[#F5F5F5] dark:hover:bg-[#333333] border border-transparent dark:border-[#383838] rounded-xl flex items-center gap-2"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>New Comparison</span>
          </Button>
        </div>
      </div>

      {/* Dual File Selection Preview Area */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {renderSlotCard('A', docA, 'Select Primary Document (File A)', 'Choose a document from your workspace library')}
        {renderSlotCard('B', docB, 'Select Comparison Target (File B)', 'Choose a second document to contrast against File A')}
      </div>

      {/* Comparison Controls / Empty State */}
      {docA && docB ? (
        <Card className="border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] rounded-2xl">
          <CardContent className="p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#171717] dark:text-white">Ready to Compare</h2>
                <p className="text-xs text-[#64748B] dark:text-[#C0C0C0]">
                  Comparing <span className="text-[#171717] dark:text-white font-medium">{docA}</span> against{' '}
                  <span className="text-[#171717] dark:text-white font-medium">{docB}</span>
                </p>
              </div>
              <Button
                onClick={handleRunComparison}
                disabled={isComparing}
                className="h-9 px-5 text-xs bg-[#171717] text-white hover:bg-[#262626] dark:bg-[#3B82F6] dark:text-white dark:hover:bg-[#2563EB] rounded-xl flex items-center gap-2 font-semibold border-0"
              >
                {isComparing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Comparing...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Run Comparison</span>
                  </>
                )}
              </Button>
            </div>

            <div className="space-y-3">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Analysis Mode
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  {COMPARISON_MODES.map((m) => {
                    const isSelected = comparisonMode === m.value
                    return (
                      <button
                        key={m.value}
                        type="button"
                        onClick={() => {
                          setComparisonMode(m.value)
                          setResult(null)
                        }}
                        className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#EFF6FF] dark:bg-[#172B45] text-[#171717] dark:text-[#F5F5F5] border-[#3B82F6] dark:border-[#60A5FA]'
                            : 'bg-white dark:bg-[#1E1E1E] text-[#171717] dark:text-[#F5F5F5] border-[#E5E7EB] dark:border-[#383838] hover:border-[#3B82F6]/60'
                        }`}
                      >
                        <div className={`text-xs font-semibold leading-snug ${isSelected ? 'text-[#1D4ED8] dark:text-[#93C5FD]' : 'text-[#171717] dark:text-[#F5F5F5]'}`}>
                          {m.label}
                        </div>
                        <p
                          className={`text-[11px] mt-1 leading-snug ${
                            isSelected
                              ? 'text-[#475569] dark:text-[#C0C0C0]'
                              : 'text-[#64748B] dark:text-[#A1A1AA]'
                          }`}
                        >
                          {m.description}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#64748B] dark:text-[#C0C0C0]">
                  Optional Custom Analysis Instructions
                </label>
                <Input
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="Optional focus (e.g., Compare only the methodologies, or find inconsistencies in figures)..."
                  className="bg-[#F8FAFC] dark:bg-[#191919] border-[#E5E7EB] dark:border-[#383838] text-xs text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#64748B] dark:placeholder:text-[#A1A1AA]"
                />
              </div>
            </div>

            {result && (
              <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#383838] space-y-3">
                <div className="flex items-center justify-between text-[11px] text-[#64748B] dark:text-[#C0C0C0]">
                  <span className="font-medium text-[#171717] dark:text-white">{result.modeLabel || 'Comparative Analysis'}</span>
                  {result.responseTime && <span>Generated in {result.responseTime}</span>}
                </div>
                <div className="rounded-xl bg-white dark:bg-[#171717] border border-[#E2E8F0] dark:border-[#383838] p-4 text-xs leading-relaxed">
                  <MarkdownRenderer
                    content={result.answer}
                    sources={mappedSources}
                    onCitationClick={openCitationInViewer}
                  />
                </div>
                {mappedSources.length > 0 && (
                  <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#383838] space-y-2">
                    <div className="flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#3B82F6] dark:text-[#60A5FA]" />
                      <span className="text-[11px] font-bold text-[#171717] dark:text-[#F5F5F5] uppercase tracking-wider">
                        Sources & Citations
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {mappedSources.map((src, idx) => (
                        <button
                          key={`${src.docName}-${src.page}-${idx}`}
                          type="button"
                          onClick={() => openCitationInViewer(src)}
                          className="text-xs px-3 py-1.5 rounded-xl bg-[#F4F4F5] dark:bg-[#242424] hover:bg-[#E4E4E7] dark:hover:bg-[#E5E7EB] dark:bg-[#242424] border border-[#E2E8F0] dark:border-[#383838] text-[#09090B] dark:text-[#171717] dark:text-white transition-all flex items-center gap-2 font-medium shadow-xs cursor-pointer"
                        >
                          <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-zinc-900 dark:bg-white !text-[#171717] dark:text-white dark:!text-black font-mono text-[10px] font-bold shrink-0">
                            {src.rank ?? idx + 1}
                          </span>
                          <span className="truncate max-w-[160px] font-medium">{src.docName}</span>
                          <span className="text-[10px] font-mono text-[#52525B] dark:text-[#A1A1AA] bg-white dark:bg-[#171717] px-1.5 py-0.5 rounded border border-[#E2E8F0] dark:border-[#383838]">
                            Page {src.page}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card className="border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] p-10 text-center rounded-2xl">
          <div className="py-8 flex flex-col items-center justify-center space-y-4 max-w-md mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-[#F1F5F9] dark:bg-[#242424] border border-[#E5E7EB] dark:border-[#383838] flex items-center justify-center text-[#171717] dark:text-white">
              <ArrowRightLeft className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold text-[#171717] dark:text-white tracking-tight">No Documents Selected for Comparison</h2>
              <p className="text-xs text-[#64748B] dark:text-[#C0C0C0] leading-relaxed">
                Select two documents to generate comparative summaries, diff matrices, and key topic contrasts.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => openPicker(!docA ? 'A' : 'B')}
              className="h-9 px-5 text-xs bg-[#171717] text-white hover:bg-[#262626] dark:bg-white dark:text-[#171717] dark:hover:bg-[#E2E8F0] rounded-xl flex items-center gap-2 font-medium border-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Select Documents to Compare</span>
            </Button>
          </div>
        </Card>
      )}

      {/* Document Picker Modal */}
      <AnimatePresence>
        {pickerSlot && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg rounded-2xl border border-[#E5E7EB] dark:border-[#383838] bg-[#F8FAFC] dark:bg-[#171717] p-5 shadow-2xl space-y-4 text-[#171717] dark:text-white"
            >
              <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#383838] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#171717] dark:text-white">
                    Select {pickerSlot === 'A' ? 'Primary Document (File A)' : 'Comparison Target (File B)'}
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-[#C0C0C0]">Choose an indexed document or upload a new one</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setPickerSlot(null)}
                  className="h-7 w-7 text-[#64748B] dark:text-[#C0C0C0] hover:text-[#171717] dark:text-white rounded-lg"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-[#C0C0C0] absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search workspace documents..."
                    className="pl-8 h-9 bg-white dark:bg-[#242424] border-[#E5E7EB] dark:border-[#383838] text-xs text-[#171717] dark:text-white placeholder:text-[#64748B]"
                  />
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => refetchDocs()}
                  className="h-9 px-2.5 border border-[#E5E7EB] dark:border-[#383838]"
                  title="Refresh document list"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </Button>
                <Button
                  size="sm"
                  onClick={() => openUploadForSlot(pickerSlot)}
                  className="h-9 px-3 text-xs bg-[#171717] text-white hover:bg-[#262626] dark:bg-white dark:text-[#171717] dark:hover:bg-[#E2E8F0] font-medium border-0"
                >
                  <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                  Upload
                </Button>
              </div>

              <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                {isLoadingDocs ? (
                  <div className="py-8 flex items-center justify-center text-xs text-[#64748B] dark:text-[#C0C0C0] gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Loading documents...</span>
                  </div>
                ) : filteredDocuments.length === 0 ? (
                  <div className="py-8 text-center space-y-2">
                    <p className="text-xs text-[#64748B] dark:text-[#C0C0C0]">
                      {documents.length === 0
                        ? 'No documents found in your workspace yet.'
                        : 'No documents match your search.'}
                    </p>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openUploadForSlot(pickerSlot)}
                      className="h-8 text-xs"
                    >
                      <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                      Upload a Document
                    </Button>
                  </div>
                ) : (
                  filteredDocuments.map((filename) => {
                    const isSelectedCurrent =
                      (pickerSlot === 'A' && docA === filename) || (pickerSlot === 'B' && docB === filename)
                    const isSelectedOther =
                      (pickerSlot === 'A' && docB === filename) || (pickerSlot === 'B' && docA === filename)

                    return (
                      <button
                        key={filename}
                        type="button"
                        onClick={() => handleSelectDocument(filename)}
                        disabled={isSelectedOther}
                        className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-white dark:bg-[#242424] hover:bg-[#F1F5F9] dark:bg-[#242424] disabled:opacity-50 disabled:cursor-not-allowed border border-[#E5E7EB] dark:border-[#383838] text-left transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText className="w-4 h-4 text-[#64748B] dark:text-[#C0C0C0] shrink-0" />
                          <span className="text-xs text-[#171717] dark:text-white truncate">{filename}</span>
                        </div>
                        {isSelectedCurrent && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                        {isSelectedOther && (
                          <span className="text-[10px] text-[#64748B] dark:text-[#C0C0C0] shrink-0">
                            Selected as {pickerSlot === 'A' ? 'File B' : 'File A'}
                          </span>
                        )}
                      </button>
                    )
                  })
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Upload Modal */}
      <UploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onUploadSuccess={handleUploadSuccess}
      />
      </motion.div>

      {/* Right-Side Document Viewer Split Panel */}
      {isViewerOpen && (
        <div className="hidden lg:block w-[44%] h-full rounded-2xl overflow-hidden border border-[#3B82F6]/30 shrink-0">
          <DocumentViewer
            filename={viewerDocName}
            targetPage={viewerTargetPage}
            highlightText={viewerHighlightText}
            sources={mappedSources}
            onSelectDocument={(name) => setViewerDocName(name)}
            onSelectSource={openCitationInViewer}
            onClose={() => setIsViewerOpen(false)}
          />
        </div>
      )}
    </div>
  )
}
