import React, { useEffect, useMemo, useRef, useState } from 'react'
import { FileText, Download, Loader2, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import apiClient from '@/api/client'

interface OfficeDocViewerProps {
  documentUrl: string
  filename: string
  fileType: 'DOCX' | 'PPTX' | string
  targetPage?: number
  highlightText?: string
}

interface PreviewPage {
  page?: number
  slide?: number
  text: string
}

function renderHighlightedText(text: string, highlight?: string, markRef?: React.RefObject<HTMLElement | null>) {
  if (!highlight || !highlight.trim()) return text
  const cleanNeedle = highlight.trim().replace(/^["']|["']$/g, '')
  if (cleanNeedle.length < 4) return text

  const lowerText = text.toLowerCase()
  const lowerNeedle = cleanNeedle.toLowerCase()
  let idx = lowerText.indexOf(lowerNeedle)
  let matchLen = cleanNeedle.length

  // Fall back to matching the first distinctive 40-char phrase if exact snippet wraps across paragraphs
  if (idx === -1 && cleanNeedle.length > 35) {
    const shortNeedle = cleanNeedle.slice(0, 45).trim()
    idx = lowerText.indexOf(shortNeedle.toLowerCase())
    matchLen = shortNeedle.length
  }

  if (idx === -1) return text

  const before = text.slice(0, idx)
  const matched = text.slice(idx, idx + matchLen)
  const after = text.slice(idx + matchLen)

  return (
    <>
      {before}
      <mark
        ref={markRef as React.RefObject<HTMLElement>}
        className="bg-[#F5C451]/55 dark:bg-[#F5C451]/35 text-[#171717] dark:text-[#F5F5F5] px-1 py-0.5 rounded font-medium"
      >
        {matched}
      </mark>
      {after}
    </>
  )
}

export const OfficeDocViewer: React.FC<OfficeDocViewerProps> = ({
  documentUrl,
  filename,
  fileType,
  targetPage = 1,
  highlightText,
}) => {
  const [pages, setPages] = useState<PreviewPage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const markRef = useRef<HTMLElement | null>(null)
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({})

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    apiClient
      .get<unknown, { success: boolean; pages: PreviewPage[] }>(
        `/documents/${encodeURIComponent(filename)}/preview`
      )
      .then((res) => {
        if (!active) return
        setPages(res.pages || [])
      })
      .catch((err: unknown) => {
        if (!active) return
        const msg = (err as { message?: string })?.message || 'Unable to load document preview.'
        setError(msg)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [filename])

  const firstMatchedPageIndex = useMemo(() => {
    if (!highlightText || !highlightText.trim()) return -1
    const clean = highlightText.trim().replace(/^["']|["']$/g, '').toLowerCase()
    const probe = clean.length > 40 ? clean.slice(0, 40) : clean
    return pages.findIndex((p) => (p.text || '').toLowerCase().includes(probe))
  }, [pages, highlightText])

  useEffect(() => {
    if (loading || pages.length === 0) return
    const timer = setTimeout(() => {
      if (markRef.current) {
        markRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
      } else if (targetPage && pageRefs.current[targetPage]) {
        pageRefs.current[targetPage]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }, 100)
    return () => clearTimeout(timer)
  }, [loading, pages, targetPage, highlightText])

  const handleDownload = () => {
    const a = document.createElement('a')
    a.href = documentUrl
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  return (
    <div className="h-full flex flex-col bg-[#F8FAFC] dark:bg-[#111111] text-[#171717] dark:text-[#F5F5F5] overflow-hidden">
      {/* Toolbar */}
      <div className="p-2.5 bg-white dark:bg-[#171717] border-b border-[#E5E7EB] dark:border-[#383838] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-[#3B82F6] dark:text-[#60A5FA] shrink-0" />
          <span className="text-xs font-semibold truncate max-w-[200px]">{filename}</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#EFF6FF] dark:bg-[#172B45] text-[#3B82F6] dark:text-[#60A5FA] shrink-0">
            {fileType.toUpperCase()}
          </span>
        </div>

        <Button
          size="sm"
          onClick={handleDownload}
          className="h-7 text-xs bg-[#171717] hover:bg-[#262626] text-white dark:bg-[#242424] dark:hover:bg-[#2E2E2E] dark:text-[#F5F5F5] border border-transparent dark:border-[#383838] font-medium px-3 flex items-center gap-1.5 shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download</span>
        </Button>
      </div>

      {/* Document Pages / Slides Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {loading ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-[#64748B] dark:text-[#C0C0C0]">
            <Loader2 className="w-5 h-5 animate-spin text-[#3B82F6]" />
            <span>Loading document preview...</span>
          </div>
        ) : error ? (
          <div className="max-w-md mx-auto mt-6 rounded-xl border border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#1E1E1E] p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-[#F5C451] shrink-0" />
              <div>
                <h4 className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">{filename}</h4>
                <p className="text-[11px] text-[#64748B] dark:text-[#C0C0C0]">
                  Full document preview is unavailable ({error}). Showing cited passage below.
                </p>
              </div>
            </div>
            {highlightText && (
              <div className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#242424] border border-[#E5E7EB] dark:border-[#383838] text-xs leading-relaxed">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#A1A1AA] block mb-1.5">
                  Cited Source Highlight
                </span>
                <mark className="bg-[#F5C451]/45 dark:bg-[#F5C451]/30 text-[#171717] dark:text-[#F5F5F5] px-1 py-0.5 rounded">
                  {highlightText}
                </mark>
              </div>
            )}
            <Button size="sm" onClick={handleDownload} className="w-full text-xs bg-[#171717] text-white hover:bg-[#262626]">
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Download Native File
            </Button>
          </div>
        ) : (
          pages.map((p, idx) => {
            const pageNum = p.page || p.slide || idx + 1
            const shouldAttachMark =
              firstMatchedPageIndex === idx || (firstMatchedPageIndex === -1 && pageNum === targetPage)
            return (
              <div
                key={pageNum}
                ref={(el) => {
                  pageRefs.current[pageNum] = el
                }}
                className="rounded-xl border border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#1E1E1E] p-5 space-y-2.5 shadow-2xs"
              >
                <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#383838] pb-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#A1A1AA]">
                    {fileType === 'PPTX' ? `Slide ${pageNum}` : `Page ${pageNum}`}
                  </span>
                </div>
                <div className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap text-[#171717] dark:text-[#F5F5F5] select-text">
                  {renderHighlightedText(p.text || '', highlightText, shouldAttachMark ? markRef : undefined)}
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
