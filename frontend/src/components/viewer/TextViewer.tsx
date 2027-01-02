import React, { useEffect, useMemo, useRef, useState } from 'react'
import { FileText, Loader2, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cleanHighlightNeedle, extractDistinctiveTokens, findHighlightRange } from './highlightUtils'

interface TextViewerProps {
  documentUrl: string
  filename: string
  highlightText?: string
}

export const TextViewer: React.FC<TextViewerProps> = ({ documentUrl, filename, highlightText }) => {
  const [content, setContent] = useState<string>('')
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const markRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let isSubscribed = true
    setIsLoading(true)
    setErrorMsg(null)

    fetch(documentUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`)
        return res.text()
      })
      .then((text) => {
        if (isSubscribed) {
          setContent(text)
          setIsLoading(false)
        }
      })
      .catch((err) => {
        if (isSubscribed) {
          setErrorMsg(err.message || 'Failed to load text file.')
          setIsLoading(false)
        }
      })

    return () => {
      isSubscribed = false
    }
  }, [documentUrl])

  const lines = useMemo(() => content.split('\n'), [content])

  const cleanNeedle = useMemo(() => cleanHighlightNeedle(highlightText), [highlightText])

  const highlightedLineSet = useMemo(() => {
    const matched = new Set<number>()
    if (!cleanNeedle || !content) return matched

    // First try exact/flexible character range across the full document
    const range = findHighlightRange(content, cleanNeedle)
    if (range) {
      let offset = 0
      lines.forEach((line, idx) => {
        const lineStart = offset
        const lineEnd = offset + line.length
        if (lineEnd > range.start && lineStart < range.end) {
          matched.add(idx)
        }
        offset = lineEnd + 1
      })
      if (matched.size > 0) return matched
    }

    // Fallback: best matching line by distinctive tokens
    const tokens = extractDistinctiveTokens(cleanNeedle)
    if (tokens.length > 0) {
      let bestIdx = -1
      let bestScore = 0
      lines.forEach((line, idx) => {
        if (line.trim().length < 6) return
        const lower = line.toLowerCase()
        let score = 0
        for (const tok of tokens) {
          if (lower.includes(tok)) score += tok.length >= 6 || /\d/.test(tok) ? 2.5 : 1.0
        }
        if (score > bestScore) {
          bestScore = score
          bestIdx = idx
        }
      })
      if (bestIdx >= 0 && bestScore >= 2.0) matched.add(bestIdx)
    }

    return matched
  }, [content, lines, cleanNeedle])

  const firstHighlightedIdx = useMemo(() => {
    const sorted = Array.from(highlightedLineSet).sort((a, b) => a - b)
    return sorted.length > 0 ? sorted[0] : -1
  }, [highlightedLineSet])

  useEffect(() => {
    if (isLoading || firstHighlightedIdx === -1) return
    const timer = setTimeout(() => {
      markRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 100)
    return () => clearTimeout(timer)
  }, [isLoading, firstHighlightedIdx, highlightText])

  const handleDownload = () => {
    const a = document.createElement('a')
    a.href = documentUrl
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  return (
    <div className="h-full flex flex-col bg-[#F8FAFC] dark:bg-[#090909] text-[#171717] dark:text-white overflow-hidden select-none">
      {/* Toolbar */}
      <div className="p-2.5 bg-white dark:bg-[#141414] border-b border-[#E5E7EB] dark:border-[#262626] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-[#3B82F6] shrink-0" />
          <span className="text-xs font-semibold truncate max-w-[200px]">{filename}</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#F1F5F9] dark:bg-[#202020] text-[#64748B] dark:text-[#A1A1AA] border border-[#E5E7EB] dark:border-[#2D2D2D]">
            TXT • {lines.length} Lines
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            onClick={handleDownload}
            className="h-7 w-7 text-[#64748B] dark:text-[#A1A1AA] hover:text-[#171717] dark:hover:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#202020] rounded-lg"
            title="Download TXT"
          >
            <Download className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto p-4 scrollbar-thin bg-[#F8FAFC] dark:bg-[#0D0D0D] space-y-3">
        {cleanNeedle && !isLoading && !errorMsg && (
          <div className="max-w-3xl mx-auto p-3 rounded-xl bg-[#FEF9E7] dark:bg-[#2A2414] border border-[#F5C451]/60 text-xs text-[#171717] dark:text-[#F5F5F5]">
            <div className="font-semibold text-[11px] uppercase tracking-wider text-[#9A6B00] dark:text-[#F5C451] mb-1">
              Cited Source Highlight
            </div>
            <p className="italic line-clamp-3">"{cleanNeedle}"</p>
          </div>
        )}

        {isLoading ? (
          <div className="h-full flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-6 h-6 text-[#3B82F6] animate-spin" />
            <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] font-mono">Loading plain text content...</p>
          </div>
        ) : errorMsg ? (
          <div className="h-full flex items-center justify-center p-6">
            <div className="text-center space-y-2 p-6 bg-white dark:bg-[#141414] border border-[#E5E7EB] dark:border-[#262626] rounded-2xl max-w-sm">
              <p className="text-sm font-semibold">Error Loading Text File</p>
              <p className="text-xs text-[#64748B] dark:text-neutral-400">{errorMsg}</p>
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-[#111111] border border-[#E5E7EB] dark:border-[#262626] rounded-2xl p-4 font-mono text-xs leading-relaxed text-[#171717] dark:text-neutral-200 shadow-sm overflow-x-auto max-w-3xl mx-auto select-text">
            {lines.map((line, idx) => {
              const isHighlighted = highlightedLineSet.has(idx)
              return (
                <div
                  key={idx}
                  ref={idx === firstHighlightedIdx ? markRef : undefined}
                  className={
                    isHighlighted
                      ? 'flex gap-4 bg-[#F5C451]/45 dark:bg-[#F5C451]/25 border-l-2 border-[#D99B1E] py-0.5 px-2 rounded-r transition-colors'
                      : 'flex gap-4 hover:bg-[#F1F5F9] dark:hover:bg-[#181818] py-0.5 px-2 rounded transition-colors'
                  }
                >
                  <span className="text-[#94A3B8] dark:text-[#525252] select-none text-right w-8 shrink-0 font-mono">
                    {idx + 1}
                  </span>
                  <span className="whitespace-pre-wrap flex-1">{line || ' '}</span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
