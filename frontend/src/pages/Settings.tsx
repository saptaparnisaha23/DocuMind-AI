import { motion } from 'framer-motion'
import { 
  Settings as SettingsIcon, 
  Sliders, 
  Cpu, 
  Key, 
  Database, 
  Save, 
  CheckCircle2,
  Sparkles
} from 'lucide-react'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export default function Settings() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6 max-w-6xl mx-auto pb-12 text-white"
    >
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-[#262626] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#1D1D1D] text-white flex items-center justify-center border border-[#262626]">
              <SettingsIcon className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-white">Workspace Settings</h1>
          </div>
          <p className="text-xs text-[#A1A1AA]">
            Configure LLM models, vector store parameters, and UI workspace preferences.
          </p>
        </div>
        <Button className="h-9 px-4 text-xs font-semibold bg-white text-black hover:bg-[#F4F4F5] rounded-xl flex items-center gap-2 border-0">
          <Save className="w-4 h-4 stroke-[2.5]" />
          <span>Save Preferences</span>
        </Button>
      </div>

      {/* Settings Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left Navigation Panel */}
        <Card className="border-[#262626] bg-[#151515] p-2 space-y-1 h-fit rounded-2xl">
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white text-black font-semibold text-sm sm:text-base border border-white">
            <Cpu className="w-4 h-4 text-black" />
            <span>LLM Model Cascade</span>
          </div>
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[#A1A1AA] hover:text-white hover:bg-[#1E1E1E] text-sm sm:text-base cursor-pointer transition-colors font-medium">
            <Database className="w-4 h-4 text-[#737373]" />
            <span>Vector DB & Chunking</span>
          </div>
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[#A1A1AA] hover:text-white hover:bg-[#1E1E1E] text-sm sm:text-base cursor-pointer transition-colors font-medium">
            <Key className="w-4 h-4 text-[#737373]" />
            <span>API Credentials</span>
          </div>
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[#A1A1AA] hover:text-white hover:bg-[#1E1E1E] text-sm sm:text-base cursor-pointer transition-colors font-medium">
            <Sliders className="w-4 h-4 text-[#737373]" />
            <span>Appearance & Theme</span>
          </div>
        </Card>

        {/* Right Settings Configuration Cards */}
        <div className="lg:col-span-2 space-y-5">
          {/* LLM Model Configuration */}
          <Card className="border-[#262626] bg-[#151515] rounded-2xl">
            <CardHeader className="p-5 pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-white" />
                  <CardTitle className="text-base sm:text-lg font-semibold text-white">LLM Provider & Cascade</CardTitle>
                </div>
                <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-[#1C1C1C] text-white border border-[#262626] font-medium">
                  Active
                </span>
              </div>
              <CardDescription className="text-sm text-[#A1A1AA]">
                Primary language model for RAG answer synthesis and automated rate-limit fallbacks.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-5 pt-0 space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-white">Primary LLM Model</label>
                <div className="p-2.5 rounded-xl bg-[#111111] border border-[#262626] flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-white" />
                    <span className="font-mono text-white">gemini-2.5-flash</span>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-white">Fallback LLM Tier</label>
                <div className="p-2.5 rounded-xl bg-[#111111] border border-[#262626] flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#737373]" />
                    <span className="font-mono text-[#A1A1AA]">gemini-1.5-flash (429 Rate Limit Fallback)</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* RAG Chunking Parameters */}
          <Card className="border-[#262626] bg-[#151515] rounded-2xl">
            <CardHeader className="p-5 pb-3">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-white" />
                <CardTitle className="text-base sm:text-lg font-semibold text-white">RAG Chunker & Vector Store</CardTitle>
              </div>
              <CardDescription className="text-sm text-[#A1A1AA]">
                HNSW indexing parameters, text segment size, and RRF rank fusion configuration.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-5 pt-0 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="font-semibold text-white text-sm">Chunk Size (Characters)</label>
                  <Input value="500" readOnly className="bg-[#111111] border-[#262626] text-sm h-8 text-white font-mono rounded-xl" />
                </div>
                <div className="space-y-1.5">
                  <label className="font-semibold text-white text-sm">Chunk Overlap (Characters)</label>
                  <Input value="50" readOnly className="bg-[#111111] border-[#262626] text-sm h-8 text-white font-mono rounded-xl" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="font-semibold text-white text-sm">Vector Store</label>
                  <Input value="ChromaDB Persistent (HNSW)" readOnly className="bg-[#111111] border-[#262626] text-sm h-8 text-white font-mono rounded-xl" />
                </div>
                <div className="space-y-1.5">
                  <label className="font-semibold text-white text-sm">Sparse Indexing</label>
                  <Input value="Rank-BM25 Sparse Keyword" readOnly className="bg-[#111111] border-[#262626] text-sm h-8 text-white font-mono rounded-xl" />
                </div>
              </div>
            </CardContent>
          </Card>

        </div>
      </div>
    </motion.div>
  )
}
