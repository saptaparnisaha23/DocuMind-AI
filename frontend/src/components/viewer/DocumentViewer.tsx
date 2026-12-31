import React, { useState } from 'react'
import {
  FileText,
  X,
  ChevronDown,
  FileQuestion,
  PanelRightClose,
  PanelRightOpen
} from 'lucide-react'
import { PdfViewer } from './PdfViewer'
import { TextViewer } from './TextViewer'
import { MarkdownViewer } from './MarkdownViewer'
import { OfficeDocViewer } from './OfficeDocViewer'
import { SourcePanel } from './SourcePanel'
import type { CitationSource } from './SourcePanel'
import { getDocumentFileUrl } from '@/api/documents'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface DocumentViewerProps {
  filename?: string | null
  targetPage?: number
  highlightText?: string
  sources?: CitationSource[]
  activeSource?: CitationSource | null
  availableDocuments?: string[]
  onSelectDocument?: (filename: string) => void
  onSelectSource?: (source: CitationSource) => void
  onClose?: () => void
}

export const DocumentViewer: React.FC<DocumentViewerProps> = ({
  filename,
  targetPage = 1,
  highlightText,
  sources = [],
  activeSource,
  onSelectDocument,
  onSelectSource,
  onClose,
}) => {
  const [isSourcePanelOpen, setIsSourcePanelOpen] = useState<boolean>(false)

  // Empty State - No source selected
  if (!filename) {
    return (
      <div className="h-full flex flex-col items-center justify-center bg-[#090909] text-white p-6 text-center select-none relative border-l border-[#262626]">
        {onClose && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="absolute top-3 right-3 text-[#A1A1AA] hover:text-white"
          >
            <X className="w-4 h-4" />
          </Button>
        )}

        <div className="w-16 h-16 rounded-2xl bg-[#141414] border border-[#262626] flex items-center justify-center text-[#A1A1AA] mb-4 shadow-xl">
          <FileQuestion className="w-8 h-8 text-white stroke-[1.5]" />
        </div>

        <h3 className="text-base font-bold text-white tracking-tight mb-1">No source selected.</h3>
        <p className="text-xs text-[#A1A1AA] max-w-xs leading-relaxed">
          Click any citation pill inside AI answers or select a document from the context panel to preview.
        </p>
      </div>
    )
  }

  // Derive document URL and file type
  const fileUrl = getDocumentFileUrl(filename)
  const ext = filename.split('.').pop()?.toLowerCase() || 'pdf'

  let fileCategory: 'PDF' | 'DOCX' | 'PPTX' | 'TXT' | 'Markdown' = 'PDF'
  if (ext === 'pdf') fileCategory = 'PDF'
  else if (ext === 'docx') fileCategory = 'DOCX'
  else if (ext === 'pptx') fileCategory = 'PPTX'
  else if (ext === 'txt') fileCategory = 'TXT'
  else if (ext === 'md' || ext === 'markdown') fileCategory = 'Markdown'

  // Unique list of documents referenced in sources
  const referencedDocs = Array.from(
    new Set(sources.map((s) => s.docName).filter(Boolean))
  )

  return (
    <div className="h-full flex flex-col bg-[#090909] text-white overflow-hidden select-none border-l border-[#262626] relative">
      {/* Master Top Header Bar */}
      <div className="p-3 bg-[#111111] border-b border-[#262626] flex items-center justify-between gap-3 shrink-0">
        {/* Document Title & Selector */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <FileText className="w-4 h-4 text-white shrink-0" />

          {referencedDocs.length > 1 && onSelectDocument ? (
            <div className="relative flex-1 max-w-xs">
              <select
                value={filename}
                onChange={(e) => onSelectDocument(e.target.value)}
                className="w-full bg-[#181818] border border-[#262626] rounded-xl py-1 px-3 pr-8 text-xs font-semibold text-white focus:outline-none focus:border-[#404040] appearance-none cursor-pointer truncate"
              >
                {referencedDocs.map((doc) => (
                  <option key={doc} value={doc} className="bg-[#111111] text-white">
                    {doc}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A1A1AA] pointer-events-none" />
            </div>
          ) : (
            <span className="text-xs font-semibold text-white truncate max-w-xs" title={filename}>
              {filename}
            </span>
          )}

          <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#1C1C1C] border border-[#262626] text-[#A1A1AA] shrink-0">
            {fileCategory}
          </span>
        </div>

        {/* Master Controls: Toggle Source Panel & Close Viewer */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsSourcePanelOpen(!isSourcePanelOpen)}
            className={cn(
              'h-7 w-7 rounded-lg transition-colors',
              isSourcePanelOpen
                ? 'bg-white text-black'
                : 'text-[#A1A1AA] hover:text-white hover:bg-[#202020]'
            )}
            title={isSourcePanelOpen ? 'Hide Source Context' : 'Show Source Context'}
          >
            {isSourcePanelOpen ? (
              <PanelRightClose className="w-4 h-4" />
            ) : (
              <PanelRightOpen className="w-4 h-4" />
            )}
          </Button>

          {onClose && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-7 w-7 text-[#A1A1AA] hover:text-white hover:bg-[#202020] rounded-lg"
              title="Close Viewer"
            >
              <X className="w-4 h-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Content Area & Source Panel Split View */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Document Main Preview */}
        <div className="flex-1 min-w-0 h-full overflow-hidden">
          {fileCategory === 'PDF' && (
            <PdfViewer
              documentUrl={fileUrl}
              filename={filename}
              targetPage={targetPage}
              highlightText={highlightText}
              sources={sources}
              activeSource={activeSource}
              onSelectSource={onSelectSource}
            />
          )}

          {fileCategory === 'TXT' && (
            <TextViewer documentUrl={fileUrl} filename={filename} highlightText={highlightText} />
          )}

          {fileCategory === 'Markdown' && (
            <MarkdownViewer documentUrl={fileUrl} filename={filename} highlightText={highlightText} />
          )}

          {(fileCategory === 'DOCX' || fileCategory === 'PPTX') && (
            <OfficeDocViewer
              documentUrl={fileUrl}
              filename={filename}
              fileType={fileCategory}
              targetPage={targetPage}
              highlightText={highlightText}
            />
          )}
        </div>

        {/* Collapsible References Panel */}
        {isSourcePanelOpen && (
          <div className="w-64 sm:w-80 h-full shrink-0">
            <SourcePanel
              sources={sources}
              activeSource={activeSource}
              onSelectSource={(src) => {
                if (onSelectSource) onSelectSource(src)
                if (onSelectDocument && src.docName !== filename) {
                  onSelectDocument(src.docName)
                }
              }}
              currentDocName={filename}
              currentPage={targetPage}
            />
          </div>
        )}
      </div>
    </div>
  )
}
