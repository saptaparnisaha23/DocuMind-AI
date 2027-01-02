import React from 'react'
import { FileText as FileTextIcon, Bookmark as BookmarkIcon, ChevronRight as ChevronRightIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface CitationSource {
  docName: string
  docId?: string
  page: number
  chunk?: number | string
  section_heading?: string
  matched_text?: string
  snippet?: string
  confidence?: number
  similarity?: number
  retrieval_relevance?: number
  source_match?: number
  source_match_pct?: number
  match_type?: string
  evidence_strength?: 'High' | 'Medium' | 'Low' | string
  rank?: number
}

interface SourcePanelProps {
  sources: CitationSource[]
  activeSource?: CitationSource | null
  onSelectSource: (source: CitationSource) => void
  currentDocName: string
  currentPage?: number
}

function normalizePercentage(value?: number): number | undefined {
  if (typeof value !== 'number' || Number.isNaN(value)) return undefined
  // Backend sends 0–100 integers; legacy callers may send 0–1 floats.
  if (value > 0 && value <= 1) return Math.round(value * 100)
  return Math.max(0, Math.min(100, Math.round(value)))
}

// Helper to derive Match Quality (High / Medium / Low) with color styling.
// Prioritizes actual source-text correspondence & citation confidence over raw retrieval score.
export function getMatchQuality(source: CitationSource): { label: string; badgeClass: string } {
  const sourceMatch = normalizePercentage(source.source_match_pct ?? source.source_match)
  const confidence = normalizePercentage(source.confidence)
  const similarity = normalizePercentage(source.similarity)
  const score = sourceMatch ?? confidence ?? similarity
  const strength = source.evidence_strength

  if (score !== undefined) {
    if (score >= 75) {
      return {
        label: 'High Match',
        badgeClass: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
      }
    }
    if (score >= 50) {
      return {
        label: 'Medium Match',
        badgeClass: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
      }
    }
    return {
      label: 'Low Match',
      badgeClass: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    }
  }

  if (strength === 'High') {
    return {
      label: 'High Match',
      badgeClass: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    }
  }
  if (strength === 'Medium') {
    return {
      label: 'Medium Match',
      badgeClass: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    }
  }
  return {
    label: 'Low Match',
    badgeClass: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  }
}

export const SourcePanel: React.FC<SourcePanelProps> = ({
  sources,
  activeSource,
  onSelectSource,
  currentDocName,
  currentPage,
}) => {
  // Filter sources relevant to current document if any, or fallback to all sources
  const currentDocSources = sources.filter(
    (s) => s.docName.toLowerCase() === currentDocName.toLowerCase()
  )

  const displaySources = currentDocSources.length > 0 ? currentDocSources : sources

  return (
    <div className="h-full flex flex-col bg-[#111111] border-l border-[#262626] text-white overflow-hidden select-none">
      {/* Header */}
      <div className="p-3 border-b border-[#262626] flex items-center justify-between shrink-0 bg-[#141414]">
        <div className="flex items-center gap-2">
          <BookmarkIcon className="w-4 h-4 text-white" />
          <h4 className="text-xs font-bold tracking-tight text-white uppercase">References</h4>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#1C1C1C] text-[#A1A1AA] border border-[#262626]">
          {displaySources.length} Reference{displaySources.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Selected Active Citation Details */}
      {activeSource ? (
        <div className="p-3.5 border-b border-[#262626] bg-[#161616] space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-xs font-semibold text-white flex items-center gap-1.5 truncate max-w-[170px]"
              title={activeSource.docName}
            >
              <FileTextIcon className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
              <span className="truncate">{activeSource.docName}</span>
            </span>

            {/* Match Quality Badge */}
            {(() => {
              const q = getMatchQuality(activeSource)
              return (
                <span
                  className={cn(
                    'text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md border shrink-0',
                    q.badgeClass
                  )}
                >
                  {q.label}
                </span>
              )
            })()}
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#A1A1AA] font-mono pt-0.5">
            <span>Page {activeSource.page}</span>
            {activeSource.section_heading && (
              <span className="truncate max-w-[140px] text-[#D4D4D4] font-sans font-medium" title={activeSource.section_heading}>
                {activeSource.section_heading}
              </span>
            )}
          </div>

          {/* Matched Text snippet */}
          {(activeSource.matched_text || activeSource.snippet) && (
            <div className="mt-2 space-y-1">
              <span className="text-[9px] uppercase tracking-wider text-[#71717A] font-bold block">
                Matched Text:
              </span>
              <div className="p-2.5 rounded-xl bg-[#0D0D0D] border border-[#262626] text-xs text-neutral-300 font-sans leading-relaxed max-h-36 overflow-y-auto scrollbar-thin select-text">
                "{activeSource.matched_text || activeSource.snippet?.replace(/<[^>]+>/g, '')}"
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="p-3 text-center border-b border-[#262626] bg-[#141414]">
          <p className="text-[11px] text-[#71717A]">Click any reference card below to jump and highlight.</p>
        </div>
      )}

      {/* Reference Cards List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2 scrollbar-thin">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#71717A] px-1 py-0.5 block">
          Document Citations
        </span>

        {displaySources.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#71717A]">
            No references found for this document.
          </div>
        ) : (
          displaySources.map((src, idx) => {
            const isCurrentPage = currentPage === src.page
            const isActive = activeSource?.docName === src.docName && activeSource?.page === src.page
            const quality = getMatchQuality(src)

            const previewText = src.matched_text || src.snippet?.replace(/<[^>]+>/g, '') || ''
            const sectionHeading = src.section_heading || `Page ${src.page}`

            return (
              <div
                key={idx}
                onClick={() => onSelectSource(src)}
                className={cn(
                  'group p-3 rounded-xl border text-xs cursor-pointer transition-all space-y-2',
                  isActive
                    ? 'bg-[#222222] border-white/40 text-white shadow-xs'
                    : isCurrentPage
                    ? 'bg-[#181818] border-[#333333] text-neutral-200 hover:border-[#404040]'
                    : 'bg-[#141414] border-[#262626] text-[#A1A1AA] hover:bg-[#1A1A1A] hover:text-white'
                )}
              >
                {/* Header row */}
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 truncate max-w-[150px]">
                    <span className="w-4 h-4 rounded bg-[#262626] text-[10px] font-mono flex items-center justify-center text-white shrink-0 font-bold">
                      {src.rank || idx + 1}
                    </span>
                    <span className="truncate text-xs font-semibold text-white" title={src.docName}>
                      📄 {src.docName}
                    </span>
                  </div>

                  <span
                    className={cn(
                      'text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded border shrink-0',
                      quality.badgeClass
                    )}
                  >
                    {quality.label}
                  </span>
                </div>

                {/* Page & Section */}
                <div className="flex items-center justify-between text-[10px] text-[#A1A1AA] font-mono px-0.5">
                  <span>Page {src.page}</span>
                  <span className="truncate max-w-[130px] font-sans font-medium text-neutral-300" title={sectionHeading}>
                    {sectionHeading}
                  </span>
                </div>

                {/* One sentence preview */}
                {previewText && (
                  <p className="text-[11px] text-[#A1A1AA] line-clamp-2 leading-relaxed font-sans group-hover:text-neutral-200">
                    "{previewText}"
                  </p>
                )}

                <div className="flex items-center justify-end text-[10px] text-[#71717A] pt-1 group-hover:text-white transition-colors">
                  <span className="flex items-center gap-0.5 font-medium">
                    View in PDF <ChevronRightIcon className="w-3 h-3" />
                  </span>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
