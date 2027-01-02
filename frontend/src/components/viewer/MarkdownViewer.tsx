import React, { useEffect, useMemo, useRef, useState } from 'react'
import { FileCode, Loader2, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MarkdownRenderer } from '@/components/ui/markdown-renderer'
import { cleanHighlightNeedle, extractDistinctiveTokens } from './highlightUtils'

interface MarkdownViewerProps {
  documentUrl: string
  filename: string
  highlightText?: string
}

export const MarkdownViewer: React.FC<MarkdownViewerProps> = ({ documentUrl, filename, highlightText }) => {
  const [content, setContent] = useState<string>('')
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)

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
          setErrorMsg(err.message || 'Failed to load Markdown file.')
          setIsLoading(false)
        }
      })

    return () => {
      isSubscribed = false
    }
  }, [documentUrl])

  const cleanNeedle = useMemo(() => cleanHighlightNeedle(highlightText), [highlightText])

  // Apply yellow <mark> highlight to matching block inside rendered Markdown & scroll into view
  useEffect(() => {
    if (isLoading || !containerRef.current) return
    const root = containerRef.current

    // Clear any previous highlights first
    root.querySelectorAll('[data-documind-hl="true"]').forEach((el) => {
      el.classList.remove(
        'bg-[#F5C451]/45',
        'dark:bg-[#F5C451]/25',
        'border-l-2',
        'border-[#D99B1E]',
        'px-2',
        'py-1',
        'rounded-r'
      )
      el.removeAttribute('data-documind-hl')
    })

    if (!cleanNeedle || cleanNeedle.length < 4) return

    const needleLower = cleanNeedle.toLowerCase()
    const probe = needleLower.length > 42 ? needleLower.slice(0, 42) : needleLower
    const tokens = extractDistinctiveTokens(cleanNeedle)

    const blocks = Array.from(root.querySelectorAll('p, li, blockquote, pre, td, th, h1, h2, h3, h4'))
    let bestEl: HTMLElement | null = null
    let bestScore = 0

    for (const block of blocks) {
      const txt = (block.textContent || '').trim().toLowerCase()
      if (txt.length < 6) continue
      if (txt.includes(probe)) {
        bestEl = block as HTMLElement
        bestScore = 100
        break
      }
      if (tokens.length > 0) {
        let score = 0
        for (const tok of tokens) {
          if (txt.includes(tok)) score += tok.length >= 6 || /\d/.test(tok) ? 2.5 : 1.0
        }
        if (score > bestScore) {
          bestScore = score
          bestEl = block as HTMLElement
        }
      }
    }

    if (bestEl && bestScore >= 2.0) {
      bestEl.setAttribute('data-documind-hl', 'true')
      bestEl.classList.add(
        'bg-[#F5C451]/45',
        'dark:bg-[#F5C451]/25',
        'border-l-2',
        'border-[#D99B1E]',
        'px-2',
        'py-1',
        'rounded-r'
      )
      setTimeout(() => {
        bestEl?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 100)
    }
  }, [isLoading, content, cleanNeedle])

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
          <FileCode className="w-4 h-4 text-[#3B82F6] shrink-0" />
          <span className="text-xs font-semibold truncate max-w-[200px]">{filename}</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#F1F5F9] dark:bg-[#202020] text-[#64748B] dark:text-[#A1A1AA] border border-[#E5E7EB] dark:border-[#2D2D2D]">
            MARKDOWN
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            onClick={handleDownload}
            className="h-7 w-7 text-[#64748B] dark:text-[#A1A1AA] hover:text-[#171717] dark:hover:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#202020] rounded-lg"
            title="Download MD"
          >
            <Download className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Rendered View */}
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
            <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] font-mono">Rendering markdown document...</p>
          </div>
        ) : errorMsg ? (
          <div className="h-full flex items-center justify-center p-6">
            <div className="text-center space-y-2 p-6 bg-white dark:bg-[#141414] border border-[#E5E7EB] dark:border-[#262626] rounded-2xl max-w-sm">
              <p className="text-sm font-semibold">Error Loading Markdown File</p>
              <p className="text-xs text-[#64748B] dark:text-neutral-400">{errorMsg}</p>
            </div>
          </div>
        ) : (
          <div
            ref={containerRef}
            className="bg-white dark:bg-[#111111] border border-[#E5E7EB] dark:border-[#262626] rounded-2xl p-6 shadow-sm max-w-3xl mx-auto select-text"
          >
            <MarkdownRenderer content={content} />
          </div>
        )}
      </div>
    </div>
  )
}
