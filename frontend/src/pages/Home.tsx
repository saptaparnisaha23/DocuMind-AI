import { motion } from 'framer-motion'
import { Sparkles, Sun, Moon, Database, Cpu, ShieldCheck, Zap } from 'lucide-react'
import { useTheme } from '@/components/providers/ThemeProvider'

export default function Home() {
  const { theme, setTheme } = useTheme()

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 relative overflow-hidden bg-[#090909] light:bg-[#F8F9FA] text-white light:text-slate-900 transition-colors duration-300">
      {/* Background Gradient Orbs */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-purple-600/10 rounded-full blur-[120px] pointer-events-none" />

      {/* Top Header / Theme Toggle */}
      <header className="absolute top-6 right-6 flex items-center gap-3">
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="p-2.5 rounded-full glass-panel hover:scale-105 transition-all text-neutral-300 light:text-slate-700 hover:text-white"
          title="Toggle Theme"
        >
          {theme === 'dark' ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-purple-600" />}
        </button>
      </header>

      {/* Main Hero Card */}
      <motion.main
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="max-w-3xl w-full glass-panel rounded-2xl p-8 sm:p-12 text-center shadow-2xl relative z-10 border border-[#262626]"
      >
        {/* Phase Badge */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-400 text-xs font-semibold uppercase tracking-wider mb-6">
          <Sparkles className="w-3.5 h-3.5" />
          <span>React 19 Frontend Active</span>
        </div>

        {/* Title */}
        <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white mb-4">
          DocuMind-AI
        </h1>

        {/* Subtitle */}
        <p className="text-base sm:text-lg text-neutral-400 light:text-slate-600 max-w-xl mx-auto mb-8">
          AI-powered document workspace for semantic search, multi-document comparison, and intelligent document analysis.
        </p>

        {/* Tech Stack Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
          <div className="p-3.5 rounded-xl bg-[#181818] border border-[#262626] flex flex-col items-center">
            <Zap className="w-6 h-6 text-amber-400 mb-2" />
            <span className="text-xs font-medium text-neutral-300">React 19 + Vite</span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#181818] border border-[#262626] flex flex-col items-center">
            <Cpu className="w-6 h-6 text-purple-400 mb-2" />
            <span className="text-xs font-medium text-neutral-300">TypeScript</span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#181818] border border-[#262626] flex flex-col items-center">
            <Database className="w-6 h-6 text-purple-400 mb-2" />
            <span className="text-xs font-medium text-neutral-300">TanStack Query</span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#181818] border border-[#262626] flex flex-col items-center">
            <ShieldCheck className="w-6 h-6 text-emerald-400 mb-2" />
            <span className="text-xs font-medium text-neutral-300">Axios & Zod</span>
          </div>
        </div>
      </motion.main>
    </div>
  )
}
