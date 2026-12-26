import React, { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { UploadCloud, X, FileText, Loader2, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { uploadDocuments } from '@/api/documents'
import { useQueryClient } from '@tanstack/react-query'

interface UploadModalProps {
  isOpen: boolean
  onClose: () => void
  onUploadSuccess?: (filenames: string[]) => void
}

export function UploadModal({ isOpen, onClose, onUploadSuccess }: UploadModalProps) {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [isUploading, setIsUploading] = useState(false)
  const [progressPercent, setProgressPercent] = useState(0)

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files)
      setSelectedFiles((prev) => [...prev, ...files])
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const files = Array.from(e.dataTransfer.files)
      setSelectedFiles((prev) => [...prev, ...files])
    }
  }

  const handleRemoveFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index))
  }

  const handleStartUpload = async () => {
    if (selectedFiles.length === 0) return

    setIsUploading(true)
    setProgressPercent(10)

    try {
      const res = await uploadDocuments(selectedFiles, (percent) => {
        setProgressPercent(percent)
      })

      if (res.success) {
        toast.success('Upload Successful', res.message || `${selectedFiles.length} file(s) ingested into knowledge base.`)
        queryClient.invalidateQueries({ queryKey: ['documents'] })
        queryClient.invalidateQueries({ queryKey: ['documents-list'] })
        queryClient.invalidateQueries({ queryKey: ['chat-sessions'] })

        const fromApi = (res.documents ?? [])
          .map((d: { document?: string; filename?: string }) => d.filename || d.document)
          .filter((name): name is string => Boolean(name))
        const uploadedNames = fromApi.length > 0 ? fromApi : selectedFiles.map((f) => f.name)

        if (onUploadSuccess) {
          onUploadSuccess(uploadedNames)
        }

        // Auto-select uploaded files in global DocumentContext
        setSelectedFiles((files) => {
          const names = files.map(f => f.name)
          if (names.length > 0) {
            try {
              const saved = localStorage.getItem('documind_selected_docs')
              const prev = saved ? JSON.parse(saved) : []
              const updated = Array.from(new Set([...prev, ...names]))
              localStorage.setItem('documind_selected_docs', JSON.stringify(updated))
            } catch {}
          }
          return []
        })

        onClose()
      } else {
        toast.error('Upload Failed', res.message || 'Unable to upload documents.')
      }
    } catch (err: any) {
      toast.error('Upload Error', err?.message || 'Error uploading files.')
    } finally {
      setIsUploading(false)
      setProgressPercent(0)
    }
  }

  if (!isOpen) return null

  return createPortal(
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          className="w-full max-w-lg rounded-2xl border border-[#CBD5E1] dark:border-[#13294B] bg-white dark:bg-[#060D1C] p-6 shadow-2xl space-y-4 text-[#0F172A] dark:text-[#F8FAFC]"
        >
          <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#262626] pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#F4F4F5] dark:bg-[#141414] border border-[#E2E8F0] dark:border-[#262626] flex items-center justify-center text-[#09090B] dark:text-white">
                <UploadCloud className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#09090B] dark:text-white">Ingest Documents</h3>
                <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">Upload PDFs, Word docs, PowerPoint, or text files</p>
              </div>
            </div>

            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-7 w-7 text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-white rounded-lg"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>

          {/* Hidden native input */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileSelect}
            multiple
            accept=".pdf,.docx,.pptx,.txt,.md"
            className="hidden"
          />

          {/* Dropzone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-[#CBD5E1] dark:border-[#262626] hover:border-[#09090B] dark:hover:border-white rounded-xl p-6 text-center cursor-pointer bg-[#F8FAFC] dark:bg-[#0A0A0A] hover:bg-[#F1F5F9] dark:hover:bg-[#141414] transition-all space-y-2"
          >
            <UploadCloud className="w-8 h-8 text-[#52525B] dark:text-[#A1A1AA] mx-auto" />
            <p className="text-xs font-medium text-[#09090B] dark:text-white">Click or drag & drop files to upload</p>
            <p className="text-[10px] text-[#71717A]">Supports PDF, DOCX, PPTX, TXT, MD</p>
          </div>

          {/* Selected Files Preview List */}
          {selectedFiles.length > 0 && (
            <div className="max-h-36 overflow-y-auto space-y-1.5 scrollbar-thin">
              {selectedFiles.map((file, idx) => (
                <div key={idx} className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#F4F4F5] dark:bg-[#141414] border border-[#E2E8F0] dark:border-[#262626] text-xs">
                  <div className="flex items-center gap-2 truncate">
                    <FileText className="w-3.5 h-3.5 text-[#52525B] dark:text-[#A1A1AA] shrink-0" />
                    <span className="truncate text-[#09090B] dark:text-white text-xs font-medium">{file.name}</span>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleRemoveFile(idx); }}
                    className="text-[#71717A] hover:text-red-400 p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Progress bar */}
          {isUploading && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#475569] dark:text-[#94A3B8]">
                <span>Ingesting into vector database...</span>
                <span className="font-mono font-medium">{progressPercent}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#E2E8F0] dark:bg-[#0B1832] overflow-hidden">
                <div
                  className="h-full bg-[#1E3A8A] dark:bg-[#2563EB] transition-all duration-200 rounded-full"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#CBD5E1] dark:border-[#13294B]">
            <Button variant="ghost" onClick={onClose} disabled={isUploading} className="text-xs">
              Cancel
            </Button>
            <Button
              onClick={handleStartUpload}
              disabled={selectedFiles.length === 0 || isUploading}
              className="bg-[#1E3A8A] hover:bg-[#1D4ED8] dark:bg-[#1E40AF] dark:hover:bg-[#1D4ED8] text-white text-xs font-semibold h-9 rounded-xl px-4 flex items-center gap-1.5 border-0"
            >
              {isUploading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Ingesting...</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Upload {selectedFiles.length > 0 ? `(${selectedFiles.length})` : ''}</span>
                </>
              )}
            </Button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  )
}
