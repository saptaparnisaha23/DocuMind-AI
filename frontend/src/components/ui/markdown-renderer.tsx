import React, { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/utils'
import { FileText, ExternalLink } from 'lucide-react'
import { getMatchQuality } from '@/components/viewer/SourcePanel'
import type { CitationSource } from '@/components/viewer/SourcePanel'

interface MarkdownRendererProps {
  content: string
  className?: string
  sources?: CitationSource[]
  onCitationClick?: (source: CitationSource) => void
}

const ClaimTextContext = React.createContext<string>('')

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'you', 'your', 'all', 'can', 'her',
  'his', 'its', 'our', 'their', 'they', 'them', 'into', 'than', 'then',
  'also', 'such', 'like', 'using', 'used', 'based', 'which', 'when', 'where',
  'who', 'how', 'why', 'what', 'more', 'most', 'some', 'any', 'each',
])

function extractPlainText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(extractPlainText).join(' ')
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode; href?: string }
    if (props?.href && props.href.startsWith('#citation-')) return ''
    return extractPlainText(props?.children)
  }
  return ''
}

function findBestMatchingSnippet(claimText: string, chunkText?: string, fallback?: string): string | undefined {
  const cleanChunk = (chunkText || '').replace(/<[^>]+>/g, '').trim()
  if (!cleanChunk || !claimText || claimText.trim().length < 6) {
    return fallback || (cleanChunk ? cleanChunk.slice(0, 240) : undefined)
  }

  const claimTokens = new Set(
    (claimText.toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter((t) => !STOPWORDS.has(t))
  )
  if (claimTokens.size === 0) {
    return fallback || cleanChunk.slice(0, 240)
  }

  const segments = cleanChunk
    .split(/(?:\n+|(?<=[.!?])\s+)/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12)

  if (segments.length === 0) {
    return fallback || cleanChunk.slice(0, 240)
  }

  let bestSeg = ''
  let bestScore = 0
  for (const seg of segments) {
    const segTokens = new Set(seg.toLowerCase().match(/[a-z0-9]{3,}/g) || [])
    let score = 0
    claimTokens.forEach((tok) => {
      if (segTokens.has(tok)) {
        // Boost longer technical terms / proper nouns / numbers
        score += tok.length >= 6 || /\d/.test(tok) ? 2.5 : 1.0
      }
    })
    if (score > bestScore) {
      bestScore = score
      bestSeg = seg
    }
  }

  if (bestScore >= 1.5 && bestSeg) {
    return bestSeg.length > 260 ? `${bestSeg.slice(0, 260).trim()}...` : bestSeg
  }
  return fallback || cleanChunk.slice(0, 240)
}

interface CitationPillProps {
  rank: number
  source?: CitationSource
  onClick?: (source: CitationSource) => void
}

const CitationPill: React.FC<CitationPillProps> = ({ rank, source, onClick }) => {
  const claimText = React.useContext(ClaimTextContext)
  const [isHovered, setIsHovered] = useState(false)
  const [isPinned, setIsPinned] = useState(false)
  const containerRef = React.useRef<HTMLSpanElement>(null)

  React.useEffect(() => {
    if (!isPinned) return
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsPinned(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [isPinned])

  const docName = source?.docName || 'Document'
  const page = source?.page || 1
  const quality = source ? getMatchQuality(source) : { label: 'High Match', badgeClass: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' }
  const showPopover = (isHovered || isPinned) && Boolean(source)

  const specificSnippet = React.useMemo(() => {
    if (!source) return undefined
    const fallback = source.matched_text || source.snippet?.replace(/<[^>]+>/g, '')
    return findBestMatchingSnippet(claimText, source.snippet, fallback)
  }, [claimText, source])

  const handleOpenSource = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (source && onClick) {
      onClick({
        ...source,
        matched_text: specificSnippet || source.matched_text,
      })
    }
    setIsPinned(false)
    setIsHovered(false)
  }

  return (
    <span
      ref={containerRef}
      className="relative inline-block mx-0.5 group/pill"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          if (!source) return
          if (isPinned && onClick) {
            onClick(source)
            setIsPinned(false)
          } else {
            setIsPinned((prev) => !prev)
          }
        }}
        className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 font-mono text-[11px] bg-zinc-900 hover:bg-zinc-700 dark:bg-white dark:hover:bg-zinc-200 !text-white dark:!text-black border border-zinc-700 dark:border-white rounded-full transition-all cursor-pointer font-semibold shadow-xs align-middle"
        title={`${docName} (Page ${page})`}
      >
        <span>{rank}</span>
      </button>

      {/* NotebookLM-Style Floating Source Preview Card */}
      {showPopover && source && (
        <div
          onClick={handleOpenSource}
          className="absolute bottom-full left-0 mb-2 w-72 sm:w-80 bg-white dark:bg-[#0A0A0A] border border-[#E2E8F0] dark:border-[#262626] rounded-2xl shadow-2xl p-3.5 z-50 text-left space-y-2.5 cursor-pointer hover:border-[#09090B] dark:hover:border-white transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#09090B] dark:text-white truncate max-w-[180px]" title={docName}>
              <FileText className="w-3.5 h-3.5 text-[#52525B] dark:text-[#A1A1AA] shrink-0" />
              <span className="truncate">{docName}</span>
            </span>
            <span className={cn('text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded border shrink-0', quality.badgeClass)}>
              {quality.label}
            </span>
          </div>

          <div className="flex items-center justify-between text-[10px] text-[#52525B] dark:text-[#A1A1AA] font-mono">
            <span>Page {page}{source.chunk ? ` · Chunk ${source.chunk}` : ''}</span>
            {source.section_heading && (
              <span className="truncate max-w-[140px] font-sans font-medium text-[#52525B] dark:text-[#A1A1AA]">
                {source.section_heading}
              </span>
            )}
          </div>

          {specificSnippet && (
            <p className="text-[11px] text-[#171717] dark:text-[#F5F5F5] line-clamp-4 leading-relaxed font-sans p-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#191919] border border-[#E5E7EB] dark:border-[#383838]">
              "{specificSnippet}"
            </p>
          )}

          <div className="flex items-center justify-end pt-0.5">
            <button
              type="button"
              onClick={handleOpenSource}
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#EFF6FF] dark:bg-[#172B45] text-[#3B82F6] dark:text-[#60A5FA] hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A5F] transition-colors"
            >
              <span>View source</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </span>
  )
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content, className, sources = [], onCitationClick }) => {
  // Pre-process text outside fenced code blocks to clean residual LaTeX and convert [1] citations into links
  const processedContent = React.useMemo(() => {
    if (!content) return ''
    const subMap: Record<string, string> = {
      '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
      '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
      a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ',
      m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ',
      u: 'ᵤ', v: 'ᵥ', x: 'ₓ',
      A: 'ₐ', E: 'ₑ', H: 'ₕ', I: 'ᵢ', J: 'ⱼ', K: 'ₖ', L: 'ₗ',
      M: 'ₘ', N: 'ₙ', O: 'ₒ', P: 'ₚ', R: 'ᵣ', S: 'ₛ', T: 'ₜ',
      U: 'ᵤ', V: 'ᵥ', X: 'ₓ',
    }
    const toSub = (txt: string) => txt.split('').map((ch) => subMap[ch] || ch).join('')

    const replaceBalancedFractions = (input: string) => {
      let out = input
      const fracRegex = /\\?(?:d|t)?frac\s*\{/g
      for (let pass = 0; pass < 6; pass++) {
        fracRegex.lastIndex = 0
        const m = fracRegex.exec(out)
        if (!m) break
        const start = m.index
        let i = m.index + m[0].length
        let depth = 1
        while (i < out.length && depth > 0) {
          if (out[i] === '{') depth++
          else if (out[i] === '}') depth--
          i++
        }
        if (depth !== 0) break
        const num = out.slice(m.index + m[0].length, i - 1).trim()
        while (i < out.length && /\s/.test(out[i])) i++
        if (out[i] !== '{') break
        const denStart = i + 1
        i = denStart
        depth = 1
        while (i < out.length && depth > 0) {
          if (out[i] === '{') depth++
          else if (out[i] === '}') depth--
          i++
        }
        if (depth !== 0) break
        const den = out.slice(denStart, i - 1).trim()
        const numFmt = /[+\-*/]/.test(num) ? `(${num})` : num
        const denFmt = /[+\-*/]/.test(den) ? `(${den})` : den
        out = out.slice(0, start) + `${numFmt} / ${denFmt}` + out.slice(i)
      }
      return out
    }

    const cleanNonCodeSegment = (segment: string) => {
      let cleaned = segment
      for (let i = 0; i < 3; i++) {
        cleaned = cleaned.replace(/\\?(?:text|mathrm|mathbf|mathit|textbf|operatorname)\{([^{}]*)\}/g, '$1')
      }
      cleaned = replaceBalancedFractions(cleaned)
      cleaned = cleaned
        .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
        .replace(/\\times/g, '×')
        .replace(/\\cdot/g, '·')
        .replace(/\\approx/g, '≈')
        .replace(/\\le(?:q)?/g, '≤')
        .replace(/\\ge(?:q)?/g, '≥')
        .replace(/\\neq/g, '≠')
        .replace(/\\pm/g, '±')
        .replace(/\\infty/g, '∞')
        .replace(/\\lceil/g, '⌈')
        .replace(/\\rceil/g, '⌉')
        .replace(/\\lfloor/g, '⌊')
        .replace(/\\rfloor/g, '⌋')
        .replace(/\$\$([\s\S]+?)\$\$/g, '$1')
        .replace(/\$([^$\n]+?)\$/g, '$1')
        .replace(/\\%/g, '%')
        .replace(/\^\{?0\}?/g, '⁰')
        .replace(/\^\{?1\}?/g, '¹')
        .replace(/\^\{?2\}?/g, '²')
        .replace(/\^\{?3\}?/g, '³')
        .replace(/\^\{?4\}?/g, '⁴')
        .replace(/\^\{?5\}?/g, '⁵')
        .replace(/\^\{?n\}?/g, 'ⁿ')
        .replace(/([A-Za-z0-9])_\{([A-Za-z0-9]{1,4})\}/g, (_m, base, sub) => `${base}${toSub(sub)}`)
        .replace(/([A-Za-z0-9])_([A-Za-z0-9]{1,2})\b/g, (_m, base, sub) => `${base}${toSub(sub)}`)
      return cleaned
        .replace(/\[(?:Citations?\s*\d+(?:\s*,\s*(?:Citations?\s*)?\d+)*)\](?!\()/gi, (match) => {
          const nums = match.match(/\d+/g) || []
          return nums.map((n) => `[ [${n}] ](#citation-${n})`).join(' ')
        })
        .replace(/\[(\d+(?:\s*,\s*\d+)*)\](?!\()/g, (match) => {
          const nums = match.match(/\d+/g) || []
          return nums.map((n) => `[ [${n}] ](#citation-${n})`).join(' ')
        })
    }
    return content
      .split(/(```[\s\S]*?```|`[^`\n]+`)/g)
      .map((part) => (part.startsWith('```') || (part.startsWith('`') && part.endsWith('`')) ? part : cleanNonCodeSegment(part)))
      .join('')
  }, [content])

  return (
    <div className={cn('prose dark:prose-invert prose-sm max-w-none space-y-3 text-[#09090B] dark:text-white leading-relaxed', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-[22px] font-bold text-[#09090B] dark:text-white border-b border-[#E2E8F0] dark:border-[#2A2A2A] pb-2 mt-6 mb-3 tracking-tight">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-[20px] font-bold text-[#09090B] dark:text-white border-b border-[#E2E8F0] dark:border-[#2A2A2A] pb-1.5 mt-5 mb-2.5 tracking-tight">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-[18px] font-bold text-[#09090B] dark:text-white mt-4 mb-2 tracking-tight">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <ClaimTextContext.Provider value={extractPlainText(children)}>
              <p className="text-[17px] leading-[1.7] my-3.5 text-[#171717] dark:text-[#F5F5F5] font-normal">
                {children}
              </p>
            </ClaimTextContext.Provider>
          ),
          ul: ({ children }) => (
            <ul className="list-disc list-outside space-y-2.5 my-4 pl-6 text-[17px] text-[#09090B] dark:text-white">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal list-outside space-y-2.5 my-4 pl-6 text-[17px] text-[#09090B] dark:text-white">
              {children}
            </ol>
          ),
          li: ({ children }) => (
            <ClaimTextContext.Provider value={extractPlainText(children)}>
              <li className="text-[17px] leading-[1.7] text-[#171717] dark:text-[#F5F5F5]">
                {children}
              </li>
            </ClaimTextContext.Provider>
          ),
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-[#CBD5E1] dark:border-[#3A3A3A] bg-[#F8FAFC] dark:bg-[#111111] pl-4 py-3 my-4 text-[#3F3F46] dark:text-[#D4D4D4] italic rounded-r-xl text-[16px] leading-[1.7]">
              {children}
            </blockquote>
          ),
          code: ({ className, children, ...props }) => {
            const match = /language-(\w+)/.exec(className || '')
            const isInline = !match && !String(children).includes('\n')
            return isInline ? (
              <code
                className="bg-[#222222] border border-[#303030] text-white font-mono text-[14px] px-2 py-0.5 rounded font-medium"
                {...props}
              >
                {children}
              </code>
            ) : (
              <div className="my-4 rounded-xl bg-[#111111] border border-[#303030] p-4 font-mono text-[14px] text-neutral-200 overflow-x-auto scrollbar-thin">
                <code {...props}>{children}</code>
              </div>
            )
          },
          a: ({ href, children, ...props }) => {
            const text = String(children || '')
            const citationMatch = href?.match(/^#citation-(\d+)$/) || text.match(/\[(\d+)\]/)
            
            if (citationMatch) {
              const rank = parseInt(citationMatch[1], 10)
              const matchingSource = sources.find(s => s.rank === rank) || sources[rank - 1]
              if (sources.length > 0 && !matchingSource) {
                return null
              }

              return (
                <CitationPill
                  rank={rank}
                  source={matchingSource}
                  onClick={(src) => onCitationClick && onCitationClick(src)}
                />
              )
            }

            return (
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                className="text-white underline underline-offset-4 hover:text-neutral-300 font-medium"
                {...props}
              >
                {children}
              </a>
            )
          },
          table: ({ children }) => (
            <div className="my-4 overflow-x-auto rounded-xl border border-[#E2E8F0] dark:border-[#262626]">
              <table className="w-full text-left border-collapse text-[15px]">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-[#F1F5F9] dark:bg-[#141414] border-b border-[#E2E8F0] dark:border-[#262626] text-[#09090B] dark:text-white">{children}</thead>,
          tbody: ({ children }) => <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#262626] bg-white dark:bg-[#0A0A0A]">{children}</tbody>,
          tr: ({ children }) => <tr className="hover:bg-[#F8FAFC] dark:hover:bg-[#141414] transition-colors">{children}</tr>,
          th: ({ children }) => <th className="p-3 font-bold text-[15px] text-[#09090B] dark:text-white">{children}</th>,
          td: ({ children }) => <td className="p-3 text-[15px] text-[#18181B] dark:text-[#E4E4E7]">{children}</td>,
          hr: () => <hr className="my-6 border-[#E2E8F0] dark:border-[#262626]" />,
          strong: ({ children }) => <strong className="font-bold text-[#09090B] dark:text-white">{children}</strong>,
          em: ({ children }) => <em className="italic text-[#18181B] dark:text-[#E4E4E7]">{children}</em>,
        }}
      >
        {processedContent}
      </ReactMarkdown>
    </div>
  )
}

