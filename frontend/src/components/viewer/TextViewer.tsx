import React, { useEffect, useState } from 'react'
import { FileText, Loader2, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface TextViewerProps {
  documentUrl: string
  filename: string
  highlightText?: string
}

export const TextViewer: React.FC<TextViewerProps> = ({ documentUrl, filename }) => {
  const [content, setContent] = useState<string>('')
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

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

  const handleDownload = () => {
    const a = document.createElement('a')
    a.href = documentUrl
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  const lines = content.split('\n')

  return (
    <div className="h-full flex flex-col bg-[#090909] text-white overflow-hidden select-none">
      {/* Toolbar */}
      <div className="p-2.5 bg-[#141414] border-b border-[#262626] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-white" />
          <span className="text-xs font-semibold truncate max-w-[200px] text-white">{filename}</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#202020] text-[#A1A1AA] border border-[#2D2D2D]">
            TXT • {lines.length} Lines
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            onClick={handleDownload}
            className="h-7 w-7 text-[#A1A1AA] hover:text-white hover:bg-[#202020] rounded-lg"
            title="Download TXT"
          >
            <Download className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto p-4 scrollbar-thin bg-[#0D0D0D]">
        {isLoading ? (
          <div className="h-full flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-6 h-6 text-white animate-spin" />
            <p className="text-xs text-[#A1A1AA] font-mono">Loading plain text content...</p>
          </div>
        ) : errorMsg ? (
          <div className="h-full flex items-center justify-center p-6">
            <div className="text-center space-y-2 p-6 bg-[#141414] border border-[#262626] rounded-2xl max-w-sm">
              <p className="text-sm font-semibold text-white">Error Loading Text File</p>
              <p className="text-xs text-neutral-400">{errorMsg}</p>
            </div>
          </div>
        ) : (
          <div className="bg-[#111111] border border-[#262626] rounded-2xl p-4 font-mono text-xs leading-relaxed text-neutral-200 shadow-xl overflow-x-auto">
            {lines.map((line, idx) => (
              <div key={idx} className="flex gap-4 hover:bg-[#181818] py-0.5 px-1 rounded transition-colors">
                <span className="text-[#525252] select-none text-right w-8 shrink-0 font-mono">{idx + 1}</span>
                <span className="whitespace-pre-wrap flex-1">{line || ' '}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
