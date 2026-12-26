import { useState } from 'react'
import { motion } from 'framer-motion'
import { Link, useNavigate } from 'react-router-dom'
import { 
  UploadCloud, 
  ArrowUpRight, 
  Send, 
  HelpCircle, 
  Brain, 
  GraduationCap, 
  Sparkles,
  Layers,
  CheckCircle2,
  GitCompare,
  FileEdit
} from 'lucide-react'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { UploadModal } from '@/components/documents/UploadModal'

export default function Dashboard() {
  const navigate = useNavigate()
  const [isDragOver, setIsDragOver] = useState(false)
  const [promptText, setPromptText] = useState('')
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false)

  const docuMindSuggestions = [
    { label: 'Summarize', icon: FileEdit, text: 'Summarize core takeaways of selected documents' },
    { label: 'Compare', icon: GitCompare, action: () => navigate('/compare') },
    { label: 'Generate Quiz', icon: GraduationCap, text: 'Generate a 5-question multiple choice quiz testing core concepts.' },
    { label: 'Flashcards', icon: Sparkles, text: 'Create revision flashcards with questions and answers.' },
    { label: 'Explain Simply', icon: HelpCircle, text: 'Explain the main ideas in beginner-friendly, plain language.' },
    { label: 'Key Topics', icon: Brain, text: 'Extract key structural topics and summary.' },
  ]

  const supportedFormats = ['PDF', 'DOCX', 'PPTX', 'TXT', 'MD']

  const handleAskPrompt = (textToSubmit: string) => {
    if (!textToSubmit.trim()) return
    const newSessionId = `session_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
    navigate(`/chat?session_id=${newSessionId}`, {
      state: {
        prompt: textToSubmit.trim(),
        autoSubmit: true
      }
    })
  }

  return (
    <div className="space-y-8 max-w-6xl mx-auto pb-16 text-white">
      {/* Shared Upload Modal */}
      <UploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
      />

      {/* 1. TOP: PROMINENT WELCOME HERO SECTION */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="rounded-2xl border border-[#262626] bg-[#111111] p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-xs"
      >
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight leading-snug">
              Ready to build your knowledge base?
            </h1>
            <span className="text-xs font-mono font-medium text-[#A1A1AA] bg-[#181818] px-2.5 py-0.5 rounded-full border border-[#262626]">
              DocuMind Workspace
            </span>
          </div>
          <p className="text-sm sm:text-base text-[#A1A1AA] max-w-3xl leading-relaxed">
            Upload documents, organize workspaces, compare files, and discover grounded answers with AI.
          </p>
        </div>
      </motion.div>

      {/* 2. MIDDLE: UPLOAD + COMPARE CARDS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LEFT CARD: Upload & Index Files */}
        <motion.div
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2 }}
          className="h-full"
        >
          <Card className="h-full border-[#262626] bg-[#151515] flex flex-col justify-between">
            <CardHeader className="p-6 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#1D1D1D] text-white flex items-center justify-center border border-[#262626]">
                  <UploadCloud className="w-5 h-5" />
                </div>
                <div>
                  <CardTitle className="text-sm font-semibold text-white">Knowledge Library Ingestion</CardTitle>
                  <CardDescription className="text-xs text-[#A1A1AA] mt-0.5">
                    Ingest PDFs, Word documents, PowerPoint slides, or text files
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 pt-0 flex-1 flex flex-col justify-between space-y-4">
              {/* Drag & Drop Area */}
              <div
                onDragOver={(e) => { e.preventDefault(); setIsDragOver(true) }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setIsDragOver(false)
                  setIsUploadModalOpen(true)
                }}
                onClick={() => setIsUploadModalOpen(true)}
                className={cn(
                  "relative flex-1 min-h-[200px] rounded-xl border border-dashed transition-all flex flex-col items-center justify-center p-6 text-center cursor-pointer group",
                  isDragOver
                    ? "border-white bg-[#1E1E1E]"
                    : "border-[#262626] bg-[#111111] hover:border-neutral-500 hover:bg-[#181818]"
                )}
              >
                <div className="w-12 h-12 rounded-2xl bg-[#1D1D1D] border border-[#262626] text-white flex items-center justify-center mb-3">
                  <UploadCloud className="w-6 h-6" />
                </div>
                <p className="text-xs font-semibold text-white mb-1">
                  Drag & Drop files here
                </p>
                <p className="text-[11px] text-[#A1A1AA] mb-4">
                  or click to browse local files for indexing
                </p>
                <Button 
                  size="sm" 
                  onClick={(e) => { e.stopPropagation(); setIsUploadModalOpen(true); }}
                  className="h-8 px-4 text-xs font-semibold bg-[#4F6BED] hover:bg-[#617BF2] text-white border-0 rounded-xl transition-colors shadow-xs"
                >
                  Upload & Index Files
                </Button>
              </div>

              {/* Supported Formats */}
              <div className="flex items-center justify-between pt-2 border-t border-[#262626] text-xs">
                <span className="text-[10px] uppercase font-semibold text-[#737373]">
                  Supported Formats:
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {supportedFormats.map((fmt) => (
                    <span key={fmt} className="px-2 py-0.5 rounded bg-[#111111] border border-[#262626] text-[10px] font-mono text-[#A1A1AA]">
                      {fmt}
                    </span>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* RIGHT CARD: Analyze & Compare */}
        <motion.div
          initial={{ opacity: 0, x: 8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2 }}
          className="h-full"
        >
          <Card className="h-full border-[#262626] bg-[#151515] flex flex-col justify-between">
            <CardHeader className="p-6 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#1D1D1D] text-white flex items-center justify-center border border-[#262626]">
                  <GitCompare className="w-5 h-5" />
                </div>
                <div>
                  <CardTitle className="text-sm font-semibold text-white">Analyze & Compare</CardTitle>
                  <CardDescription className="text-xs text-[#A1A1AA] mt-0.5">
                    Multi-document comparative analysis engine
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 pt-0 flex-1 flex flex-col justify-between space-y-4">
              <div className="flex-1 min-h-[200px] rounded-xl border border-[#262626] bg-[#111111] p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-white" />
                    <h3 className="text-xs font-semibold text-white">Cross-Document Intelligence</h3>
                  </div>
                  <p className="text-xs text-[#A1A1AA] leading-relaxed">
                    Compare contracts, extract key deltas, and discover contrasting topics across multiple files simultaneously.
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#262626] text-xs">
                  <div className="flex items-center gap-2 text-[#A1A1AA]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />
                    <span>Side-by-side topic contrast & delta analysis</span>
                  </div>
                  <div className="flex items-center gap-2 text-[#A1A1AA]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />
                    <span>Cross-file semantic summary matrices</span>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <Link to="/compare" className="w-full">
                  <Button className="w-full h-9 text-xs font-semibold bg-[#4F6BED] hover:bg-[#617BF2] text-white border-0 rounded-xl flex items-center justify-center gap-2 transition-colors shadow-xs">
                    <span>Analyze & Compare</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* 3. BOTTOM: ASK DOCUMIND AI */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: 0.1 }}
        className="max-w-3xl mx-auto space-y-4 pt-4"
      >
        <div className="flex items-center justify-center gap-2 text-center">
          <Brain className="w-4 h-4 text-[#8B7CF6]" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#8B7CF6]">
            Ask DocuMind AI
          </h2>
        </div>

        {/* Minimal Input Bar */}
        <div className="relative rounded-2xl border border-[#262626] bg-[#141414] p-1.5 pl-4 pr-2 flex items-center gap-3 shadow-xs focus-within:border-[#404040] focus-within:ring-1 focus-within:ring-white/20 transition-all">
          <input
            type="text"
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && promptText.trim()) {
                handleAskPrompt(promptText)
              }
            }}
            placeholder="Ask anything about your uploaded documents..."
            className="w-full bg-transparent text-sm sm:text-base text-white placeholder:text-sm placeholder:text-[#737373] focus:outline-none"
          />
          <button 
            onClick={() => handleAskPrompt(promptText)}
            className="h-8 w-8 bg-[#4F6BED] hover:bg-[#617BF2] text-white rounded-xl flex items-center justify-center shrink-0 transition-all shadow-xs cursor-pointer"
            title="Ask"
          >
            <Send className="w-3.5 h-3.5 text-white stroke-[2.5]" />
          </button>
        </div>

        {/* Action Chips */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {docuMindSuggestions.map((chip) => (
            <button
              key={chip.label}
              onClick={() => {
                if (chip.action) {
                  chip.action()
                } else if (chip.text) {
                  handleAskPrompt(chip.text)
                }
              }}
              className="text-xs sm:text-sm px-3 py-1.5 rounded-full bg-[#141414] hover:bg-white hover:text-black border border-[#262626] text-[#A1A1AA] transition-all flex items-center gap-1.5 font-medium cursor-pointer"
            >
              <chip.icon className="w-3.5 h-3.5 shrink-0 text-[#737373]" />
              <span>{chip.label}</span>
            </button>
          ))}
        </div>
      </motion.div>
    </div>
  )
}
