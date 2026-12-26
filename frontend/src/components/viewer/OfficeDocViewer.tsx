import React from 'react'
import { FileText, Download, Sparkles, BookOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface OfficeDocViewerProps {
  documentUrl: string
  filename: string
  fileType: 'DOCX' | 'PPTX' | string
  highlightText?: string
}

export const OfficeDocViewer: React.FC<OfficeDocViewerProps> = ({
  documentUrl,
  filename,
  fileType,
  highlightText,
}) => {
  const handleDownload = () => {
    const a = document.createElement('a')
    a.href = documentUrl
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  return (
    <div className="h-full flex flex-col bg-[#090909] text-white overflow-hidden select-none">
      {/* Toolbar */}
      <div className="p-2.5 bg-[#141414] border-b border-[#262626] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-white" />
          <span className="text-xs font-semibold truncate max-w-[200px] text-white">{filename}</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#202020] text-[#A1A1AA] border border-[#2D2D2D]">
            {fileType.toUpperCase()}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            onClick={handleDownload}
            className="h-7 text-xs bg-white text-black hover:bg-[#F4F4F5] font-medium px-3 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </Button>
        </div>
      </div>

      {/* Office Document Content Overview */}
      <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center scrollbar-thin bg-[#0D0D0D]">
        <div className="max-w-md w-full bg-[#111111] border border-[#262626] rounded-2xl p-6 space-y-5 text-center shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-[#1A1A1A] border border-[#2D2D2D] flex items-center justify-center text-white mx-auto">
            <BookOpen className="w-6 h-6 text-white" />
          </div>

          <div className="space-y-1.5">
            <h3 className="text-sm font-bold text-white tracking-tight">{filename}</h3>
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Office format (<span className="font-mono text-white">{fileType}</span>) parsed and indexed by DocuMind-AI retrieval engine.
            </p>
          </div>

          {highlightText && (
            <div className="space-y-1 text-left pt-2 border-t border-[#262626]">
              <span className="text-[10px] uppercase font-semibold text-[#71717A] block">Reference Text Snippet:</span>
              <div className="p-3 rounded-xl bg-[#171717] border border-[#262626] font-mono text-xs text-neutral-300 leading-relaxed">
                "{highlightText}"
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-[#262626] flex items-center justify-between text-xs text-[#71717A]">
            <span className="flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#A1A1AA]" />
              RAG Chunk Indexed
            </span>
            <button
              onClick={handleDownload}
              className="text-white hover:underline font-medium text-xs flex items-center gap-1"
            >
              <Download className="w-3 h-3" /> Download Native File
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
