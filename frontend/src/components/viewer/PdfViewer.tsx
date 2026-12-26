import React, { useEffect, useRef, useState, useCallback } from 'react'
import * as pdfjsLib from 'pdfjs-dist'
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Download,
  Search,
  Loader2,
  ArrowUp,
  ArrowDown,
  X,
  AlertTriangle,
  RotateCw,
  Bookmark,
  ExternalLink,
  ChevronUp,
  ChevronDown
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { CitationSource } from './SourcePanel'

// Configure worker src with Vite local worker URL
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker

// Document Cache in memory (ArrayBuffer cache) to avoid refetching
const pdfDataCache = new Map<string, ArrayBuffer>()

interface PdfViewerProps {
  documentUrl: string
  filename: string
  targetPage?: number
  highlightText?: string
  sources?: CitationSource[]
  activeSource?: CitationSource | null
  onSelectSource?: (source: CitationSource) => void
  onPageChange?: (page: number) => void
}

export const PdfViewer: React.FC<PdfViewerProps> = ({
  documentUrl,
  filename,
  targetPage = 1,
  highlightText,
  sources = [],
  activeSource,
  onSelectSource,
  onPageChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map())

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null)
  const [numPages, setNumPages] = useState<number>(0)
  const [currentPage, setCurrentPage] = useState<number>(targetPage)
  const [pageInput, setPageInput] = useState<string>(String(targetPage))
  const [scale, setScale] = useState<number>(1.0)
  const [fitMode, setFitMode] = useState<'custom' | 'width' | 'page'>('width')
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false)

  // Search in Document state
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false)
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [searchResults, setSearchResults] = useState<Array<{ page: number; index: number }>>([])
  const [currentMatchIndex, setCurrentMatchIndex] = useState<number>(0)
  const [isSearching, setIsSearching] = useState<boolean>(false)

  // Filter sources for current document
  const docSources = sources.filter(
    (s) => s.docName.toLowerCase() === filename.toLowerCase()
  )
  const activeSourceIndex = activeSource
    ? docSources.findIndex(
        (s) => s.page === activeSource.page && (s.rank === activeSource.rank || s.matched_text === activeSource.matched_text)
      )
    : -1

  // Load PDF Document via ArrayBuffer fetch
  const loadPdfDocument = useCallback(async () => {
    setIsLoading(true)
    setErrorMsg(null)

    try {
      let arrayBuffer: ArrayBuffer

      if (pdfDataCache.has(documentUrl)) {
        arrayBuffer = pdfDataCache.get(documentUrl)!.slice(0)
      } else {
        const response = await fetch(documentUrl)
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText || 'Unable to fetch PDF file.'}`)
        }

        const fetchedBuffer = await response.arrayBuffer()
        pdfDataCache.set(documentUrl, fetchedBuffer.slice(0))
        arrayBuffer = fetchedBuffer
      }

      const loadingTask = pdfjsLib.getDocument({
        data: arrayBuffer,
        cMapUrl: `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/cmaps/`,
        cMapPacked: true,
      })

      const loadedDoc = await loadingTask.promise
      setPdfDoc(loadedDoc)
      setNumPages(loadedDoc.numPages)
      setIsLoading(false)
    } catch (err: any) {
      console.error('[PdfViewer] PDF load error:', err)
      setErrorMsg(err?.message || 'Unable to load PDF document.')
      setIsLoading(false)
    }
  }, [documentUrl])

  useEffect(() => {
    loadPdfDocument()
  }, [loadPdfDocument])

  // Scroll to target page when targetPage changes or after pages finish rendering
  useEffect(() => {
    if (!numPages || isLoading) return
    const validPage = Math.min(Math.max(1, targetPage), numPages)
    setCurrentPage(validPage)
    setPageInput(String(validPage))

    const scrollToTarget = (behavior: ScrollBehavior) => {
      const targetEl = pageRefs.current.get(validPage)
      if (targetEl) {
        targetEl.scrollIntoView({ behavior, block: 'start' })
      }
    }

    const rafId = requestAnimationFrame(() => scrollToTarget('auto'))
    const t1 = window.setTimeout(() => scrollToTarget('auto'), 180)
    const t2 = window.setTimeout(() => scrollToTarget('smooth'), 450)

    return () => {
      cancelAnimationFrame(rafId)
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [targetPage, numPages, isLoading])

  // Track active page on scroll
  const handleScroll = useCallback(() => {
    if (!containerRef.current || pageRefs.current.size === 0) return

    const containerTop = containerRef.current.getBoundingClientRect().top
    let closestPage = 1
    let minDistance = Infinity

    pageRefs.current.forEach((el, pageNum) => {
      if (el) {
        const dist = Math.abs(el.getBoundingClientRect().top - containerTop - 40)
        if (dist < minDistance) {
          minDistance = dist
          closestPage = pageNum
        }
      }
    })

    if (closestPage !== currentPage) {
      setCurrentPage(closestPage)
      setPageInput(String(closestPage))
      if (onPageChange) onPageChange(closestPage)
    }
  }, [currentPage, onPageChange])

  // Navigation handlers
  const handleJumpToPage = (e: React.FormEvent) => {
    e.preventDefault()
    const pageNum = parseInt(pageInput, 10)
    if (!isNaN(pageNum) && pageNum >= 1 && pageNum <= numPages) {
      setCurrentPage(pageNum)
      const targetEl = pageRefs.current.get(pageNum)
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    } else {
      setPageInput(String(currentPage))
    }
  }

  const handlePrevPage = () => {
    if (currentPage > 1) {
      const prev = currentPage - 1
      setCurrentPage(prev)
      setPageInput(String(prev))
      const targetEl = pageRefs.current.get(prev)
      if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }

  const handleNextPage = () => {
    if (currentPage < numPages) {
      const next = currentPage + 1
      setCurrentPage(next)
      setPageInput(String(next))
      const targetEl = pageRefs.current.get(next)
      if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }

  const handlePrevCitation = () => {
    if (docSources.length === 0 || !onSelectSource) return
    const prevIdx = activeSourceIndex > 0 ? activeSourceIndex - 1 : docSources.length - 1
    onSelectSource(docSources[prevIdx])
  }

  const handleNextCitation = () => {
    if (docSources.length === 0 || !onSelectSource) return
    const nextIdx = activeSourceIndex >= 0 && activeSourceIndex < docSources.length - 1 ? activeSourceIndex + 1 : 0
    onSelectSource(docSources[nextIdx])
  }

  const handleZoomIn = () => {
    setFitMode('custom')
    setScale((prev) => Math.min(prev + 0.15, 3.0))
  }

  const handleZoomOut = () => {
    setFitMode('custom')
    setScale((prev) => Math.max(prev - 0.15, 0.5))
  }

  const handleFitWidth = () => {
    setFitMode('width')
    setScale(1.0)
  }

  const handleFitPage = () => {
    setFitMode('page')
    setScale(0.85)
  }

  const handleDownload = () => {
    const a = document.createElement('a')
    a.href = documentUrl
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  const handleOpenFullDocument = () => {
    window.open(documentUrl, '_blank')
  }

  const toggleFullscreen = () => {
    if (!containerRef.current) return
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.()
      setIsFullscreen(true)
    } else {
      document.exitFullscreen?.()
      setIsFullscreen(false)
    }
  }

  // Keyword Search inside Document
  const handlePerformSearch = async () => {
    if (!searchQuery.trim() || !pdfDoc) return
    setIsSearching(true)
    const queryLower = searchQuery.toLowerCase().trim()
    const matches: Array<{ page: number; index: number }> = []

    for (let i = 1; i <= pdfDoc.numPages; i++) {
      const page = await pdfDoc.getPage(i)
      const textContent = await page.getTextContent()
      const pageText = textContent.items.map((item: any) => item.str).join(' ').toLowerCase()

      let matchIdx = pageText.indexOf(queryLower)
      let count = 0
      while (matchIdx !== -1) {
        matches.push({ page: i, index: count })
        count++
        matchIdx = pageText.indexOf(queryLower, matchIdx + queryLower.length)
      }
    }

    setSearchResults(matches)
    setCurrentMatchIndex(0)
    setIsSearching(false)

    if (matches.length > 0) {
      const firstMatch = matches[0]
      setCurrentPage(firstMatch.page)
      setPageInput(String(firstMatch.page))
      const targetEl = pageRefs.current.get(firstMatch.page)
      if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }

  const handleNextMatch = () => {
    if (searchResults.length === 0) return
    const nextIdx = (currentMatchIndex + 1) % searchResults.length
    setCurrentMatchIndex(nextIdx)
    const match = searchResults[nextIdx]
    setCurrentPage(match.page)
    setPageInput(String(match.page))
    const targetEl = pageRefs.current.get(match.page)
    if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const handlePrevMatch = () => {
    if (searchResults.length === 0) return
    const prevIdx = (currentMatchIndex - 1 + searchResults.length) % searchResults.length
    setCurrentMatchIndex(prevIdx)
    const match = searchResults[prevIdx]
    setCurrentPage(match.page)
    setPageInput(String(match.page))
    const targetEl = pageRefs.current.get(match.page)
    if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <div
      ref={containerRef}
      className="h-full flex flex-col bg-[#090909] text-white select-none relative overflow-hidden"
    >
      {/* PDF Viewer Header Toolbar */}
      <div className="p-2.5 bg-[#141414] border-b border-[#262626] flex items-center justify-between gap-2 shrink-0 overflow-x-auto scrollbar-none">
        {/* Document Info & Citation Indicator */}
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-white truncate max-w-[160px] sm:max-w-[220px]" title={filename}>
            📄 {filename}
          </span>

          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#1C1C1C] border border-[#2D2D2D] text-[#A1A1AA] shrink-0">
            Page {currentPage} of {numPages || 1}
          </span>

          {docSources.length > 0 && (
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 shrink-0 font-semibold flex items-center gap-1">
              <Bookmark className="w-3 h-3 text-amber-400" />
              Citation {activeSourceIndex >= 0 ? activeSourceIndex + 1 : 1} of {docSources.length}
            </span>
          )}
        </div>

        {/* Navigation & Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Citation prev/next buttons */}
          {docSources.length > 1 && (
            <div className="flex items-center gap-1 border-r border-[#262626] pr-2">
              <Button
                variant="ghost"
                size="icon"
                onClick={handlePrevCitation}
                className="h-7 w-7 text-[#A1A1AA] hover:text-white hover:bg-[#202020] rounded-lg"
                title="Previous Citation"
              >
                <ChevronUp className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleNextCitation}
                className="h-7 w-7 text-[#A1A1AA] hover:text-white hover:bg-[#202020] rounded-lg"
                title="Next Citation"
              >
                <ChevronDown className="w-4 h-4" />
              </Button>
            </div>
          )}

          {/* Page Navigation */}
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={handlePrevPage}
              disabled={currentPage <= 1 || isLoading}
              className="h-7 w-7 text-[#A1A1AA] hover:text-white hover:bg-[#202020] disabled:opacity-30 rounded-lg"
              title="Previous Page"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>

            <form onSubmit={handleJumpToPage} className="flex items-center gap-1 text-xs">
              <input
                type="text"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                disabled={isLoading}
                className="w-10 bg-[#1C1C1C] border border-[#2D2D2D] text-center rounded py-0.5 text-xs text-white font-mono focus:outline-none focus:border-[#404040]"
              />
              <span className="text-[#71717A] text-xs font-mono">/ {numPages || 1}</span>
            </form>

            <Button
              variant="ghost"
              size="icon"
              onClick={handleNextPage}
              disabled={currentPage >= numPages || isLoading}
              className="h-7 w-7 text-[#A1A1AA] hover:text-white hover:bg-[#202020] disabled:opacity-30 rounded-lg"
              title="Next Page"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center gap-1 border-x border-[#262626] px-2 hidden sm:flex">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleZoomOut}
              disabled={isLoading}
              className="h-7 w-7 text-[#A1A1AA] hover:text-white hover:bg-[#202020] rounded-lg"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </Button>

            <span className="text-[11px] font-mono text-[#A1A1AA] min-w-[42px] text-center">
              {Math.round(scale * 100)}%
            </span>

            <Button
              variant="ghost"
              size="icon"
              onClick={handleZoomIn}
              disabled={isLoading}
              className="h-7 w-7 text-[#A1A1AA] hover:text-white hover:bg-[#202020] rounded-lg"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </Button>

            <button
              onClick={handleFitWidth}
              className={cn(
                'px-2 py-0.5 rounded text-[10px] font-medium transition-colors border',
                fitMode === 'width'
                  ? 'bg-white text-black border-white'
                  : 'bg-[#1A1A1A] text-[#A1A1AA] border-[#262626] hover:text-white'
              )}
            >
              Fit Width
            </button>
            <button
              onClick={handleFitPage}
              className={cn(
                'px-2 py-0.5 rounded text-[10px] font-medium transition-colors border',
                fitMode === 'page'
                  ? 'bg-white text-black border-white'
                  : 'bg-[#1A1A1A] text-[#A1A1AA] border-[#262626] hover:text-white'
              )}
            >
              Fit Page
            </button>
          </div>

          {/* Search, Download & Actions */}
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsSearchOpen(!isSearchOpen)}
              className={cn(
                'h-7 w-7 rounded-lg transition-colors',
                isSearchOpen ? 'bg-white text-black' : 'text-[#A1A1AA] hover:text-white hover:bg-[#202020]'
              )}
              title="Search inside PDF"
            >
              <Search className="w-3.5 h-3.5" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={handleDownload}
              className="h-7 w-7 text-[#A1A1AA] hover:text-white hover:bg-[#202020] rounded-lg"
              title="Download PDF"
            >
              <Download className="w-3.5 h-3.5" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={handleOpenFullDocument}
              className="h-7 w-7 text-[#A1A1AA] hover:text-white hover:bg-[#202020] rounded-lg hidden sm:flex"
              title="Open Full Document in New Tab"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={toggleFullscreen}
              className="h-7 w-7 text-[#A1A1AA] hover:text-white hover:bg-[#202020] rounded-lg"
              title="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </Button>
          </div>
        </div>
      </div>

      {/* Search Bar Drawer */}
      {isSearchOpen && (
        <div className="p-2 bg-[#171717] border-b border-[#262626] flex items-center justify-between gap-2 px-3">
          <div className="flex items-center gap-2 flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handlePerformSearch()}
              placeholder="Find keyword in document..."
              className="w-full bg-[#111111] border border-[#262626] rounded-lg py-1 px-2.5 text-xs text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#404040]"
            />
            <Button
              size="sm"
              onClick={handlePerformSearch}
              disabled={isSearching}
              className="h-7 text-xs bg-white text-black hover:bg-[#F4F4F5] px-2.5"
            >
              {isSearching ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Find'}
            </Button>
          </div>

          {searchResults.length > 0 && (
            <div className="flex items-center gap-2 text-xs text-[#A1A1AA] font-mono">
              <span>
                {currentMatchIndex + 1} of {searchResults.length}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handlePrevMatch}
                  className="h-6 w-6 text-[#A1A1AA] hover:text-white"
                >
                  <ArrowUp className="w-3 h-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleNextMatch}
                  className="h-6 w-6 text-[#A1A1AA] hover:text-white"
                >
                  <ArrowDown className="w-3 h-3" />
                </Button>
              </div>
            </div>
          )}

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsSearchOpen(false)}
            className="h-6 w-6 text-[#71717A] hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
      )}

      {/* Main PDF Canvas Scroll Viewport */}
      <div
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto p-4 flex flex-col items-center gap-6 scrollbar-thin bg-[#0D0D0D]"
      >
        {isLoading ? (
          <div className="my-auto flex flex-col items-center justify-center space-y-3 py-16">
            <Loader2 className="w-7 h-7 text-white animate-spin" />
            <p className="text-xs text-[#A1A1AA] font-mono">Rendering PDF pages...</p>
          </div>
        ) : errorMsg ? (
          <div className="my-auto text-center space-y-3 max-w-md p-6 bg-[#141414] border border-[#262626] rounded-2xl shadow-2xl">
            <div className="w-10 h-10 rounded-full bg-red-500/10 text-red-400 flex items-center justify-center mx-auto border border-red-500/20">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">Unable to load PDF.</p>
              <p className="text-xs text-neutral-400 leading-relaxed font-mono px-2 py-1 bg-[#1A1A1A] rounded border border-[#262626]">{errorMsg}</p>
            </div>
            <Button
              size="sm"
              onClick={() => loadPdfDocument()}
              className="h-8 text-xs bg-white text-black hover:bg-[#F4F4F5] rounded-xl font-medium px-4 gap-1.5"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Retry Loading</span>
            </Button>
          </div>
        ) : (
          Array.from({ length: numPages }, (_, index) => {
            const pageNum = index + 1
            const isTarget = pageNum === targetPage

            return (
              <div
                key={pageNum}
                ref={(el) => {
                  if (el) pageRefs.current.set(pageNum, el)
                  else pageRefs.current.delete(pageNum)
                }}
                className={cn(
                  'relative w-full shrink-0 flex justify-center rounded-xl overflow-hidden shadow-lg transition-all border',
                  isTarget
                    ? 'ring-2 ring-amber-400/80 border-amber-400 bg-white dark:bg-[#141414]'
                    : 'border-[#E2E8F0] dark:border-[#262626] bg-white dark:bg-[#111111]'
                )}
              >
                {/* Page Header Tag */}
                <div className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md bg-black/80 backdrop-blur-xs text-[10px] font-mono text-white border border-[#333333]">
                  Page {pageNum}
                </div>

                <PdfPageItem
                  pageNum={pageNum}
                  pdfDoc={pdfDoc}
                  scale={scale}
                  fitMode={fitMode}
                  isTarget={isTarget}
                  highlightText={highlightText}
                />
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

// Subcomponent for individual page canvas rendering & paragraph highlighting
interface PdfPageItemProps {
  pageNum: number
  pdfDoc: pdfjsLib.PDFDocumentProxy | null
  scale: number
  fitMode: string
  isTarget?: boolean
  highlightText?: string
}

const PdfPageItem: React.FC<PdfPageItemProps> = ({ pageNum, pdfDoc, scale, fitMode, isTarget, highlightText }) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const renderTaskRef = useRef<any>(null)

  const renderCanvas = useCallback(async () => {
    if (!pdfDoc || !canvasRef.current || !containerRef.current) return

    const canvas = canvasRef.current
    const container = containerRef.current
    const containerWidth = container.clientWidth || 600

    try {
      const page = await pdfDoc.getPage(pageNum)
      const unscaledViewport = page.getViewport({ scale: 1.0 })

      let finalScale = scale
      if (fitMode === 'width' && containerWidth > 40) {
        finalScale = Math.max(0.5, (containerWidth - 24) / unscaledViewport.width)
      } else if (fitMode === 'page') {
        finalScale = 0.85
      }

      const viewport = page.getViewport({ scale: finalScale })
      const outputScale = window.devicePixelRatio || 1

      canvas.width = Math.floor(viewport.width * outputScale)
      canvas.height = Math.floor(viewport.height * outputScale)
      canvas.style.width = `${Math.floor(viewport.width)}px`
      canvas.style.height = `${Math.floor(viewport.height)}px`

      const ctx = canvas.getContext('2d')
      if (!ctx) return

      const renderContext = {
        canvasContext: ctx,
        canvas: canvas,
        viewport: viewport,
        transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined,
      }

      // Cancel previous render task if active
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel()
        renderTaskRef.current = null
      }

      const task = (page as any).render(renderContext)
      renderTaskRef.current = task

      await task.promise
      renderTaskRef.current = null

      // Draw semi-transparent yellow highlight ONLY on the specific matching paragraph/lines
      if (isTarget && highlightText && highlightText.trim()) {
        try {
          const textContent = await page.getTextContent()
          const stopWords = new Set([
            'this', 'that', 'with', 'from', 'have', 'they', 'their', 'which', 'when',
            'what', 'where', 'were', 'been', 'will', 'would', 'could', 'should', 'into',
            'about', 'also', 'more', 'most', 'some', 'such', 'only', 'than', 'then',
            'page', 'section', 'chunk', 'document', 'between', 'through'
          ])
          const cleanHighlight = highlightText
            .replace(/<[^>]+>/g, ' ')
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
          const hlWords = cleanHighlight.split(' ').filter(Boolean)
          const distinctiveTerms = Array.from(
            new Set(hlWords.filter((w) => w.length > 3 && !stopWords.has(w)))
          )
          const phrases: string[] = []
          for (let i = 0; i <= hlWords.length - 4; i++) {
            phrases.push(hlWords.slice(i, i + 4).join(' '))
          }

          // Group PDF text items into visual lines by Y coordinate
          type LineBox = { y: number; text: string; boxes: Array<{ x: number; y: number; w: number; h: number }> }
          const lines: LineBox[] = []
          for (const item of textContent.items as any[]) {
            if (!item.str || !item.str.trim()) continue
            const tx = pdfjsLib.Util.transform(viewport.transform, item.transform)
            const fontHeight = Math.abs(tx[3]) || 14
            const fontWidth = (item.width || 40) * viewport.scale
            const box = { x: tx[4], y: tx[5] - fontHeight, w: fontWidth || 50, h: fontHeight || 14 }
            const existing = lines.find((l) => Math.abs(l.y - tx[5]) <= 6)
            if (existing) {
              existing.text += ' ' + item.str
              existing.boxes.push(box)
            } else {
              lines.push({ y: tx[5], text: item.str, boxes: [box] })
            }
          }
          lines.sort((a, b) => a.y - b.y)

          const lineScores = lines.map((line) => {
            const normLine = line.text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
            let score = 0
            for (const term of distinctiveTerms) {
              if (normLine.includes(term)) score += 1
            }
            for (const ph of phrases) {
              if (normLine.includes(ph)) score += 5
            }
            return score
          })

          // Pick the single highest-scoring contiguous paragraph block
          let bestStart = -1
          let bestEnd = -1
          let bestBlockScore = 0
          let curStart = -1
          let curScore = 0

          for (let i = 0; i < lines.length; i++) {
            const s = lineScores[i]
            if (s >= 2) {
              if (curStart === -1) curStart = i
              curScore += s
              if (curScore > bestBlockScore) {
                bestBlockScore = curScore
                bestStart = curStart
                bestEnd = i
              }
            } else {
              curStart = -1
              curScore = 0
            }
          }

          const matchedBoxes: Array<{ x: number; y: number; w: number; h: number }> = []
          if (bestStart !== -1) {
            for (let i = bestStart; i <= bestEnd; i++) {
              matchedBoxes.push(...lines[i].boxes)
            }
          } else {
            // Fallback: highlight only the single top-scoring line
            let maxIdx = -1
            let maxVal = 0
            lineScores.forEach((v, idx) => {
              if (v > maxVal) {
                maxVal = v
                maxIdx = idx
              }
            })
            if (maxIdx !== -1 && maxVal >= 1) {
              matchedBoxes.push(...lines[maxIdx].boxes)
            }
          }

          if (matchedBoxes.length > 0) {
            ctx.save()
            ctx.fillStyle = 'rgba(254, 240, 138, 0.45)'
            ctx.strokeStyle = 'rgba(234, 179, 8, 0.85)'
            ctx.lineWidth = 1.5

            for (const b of matchedBoxes) {
              const scaledX = b.x * outputScale
              const scaledY = b.y * outputScale
              const scaledW = b.w * outputScale
              const scaledH = b.h * outputScale
              ctx.fillRect(scaledX, scaledY, scaledW, scaledH)
              ctx.strokeRect(scaledX, scaledY, scaledW, scaledH)
            }
            ctx.restore()
          }
        } catch (e) {
          console.warn('[PdfViewer] Highlight rendering exception:', e)
        }
      }
    } catch (err: any) {
      if (err?.name !== 'RenderingCancelledException') {
        console.warn(`[PdfViewer] Render page ${pageNum} error:`, err)
      }
    }
  }, [pageNum, pdfDoc, scale, fitMode, isTarget, highlightText])

  useEffect(() => {
    renderCanvas()

    return () => {
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel()
        renderTaskRef.current = null
      }
    }
  }, [renderCanvas])

  return (
    <div ref={containerRef} className="w-full p-2 flex justify-center bg-[#F8FAFC] dark:bg-[#0A0A0A]">
      <canvas ref={canvasRef} className="block rounded shadow-md max-w-full" />
    </div>
  )
}
