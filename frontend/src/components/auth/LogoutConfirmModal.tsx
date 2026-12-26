import { motion, AnimatePresence } from 'framer-motion'
import { LogOut, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/context/AuthContext'
import { useNavigate } from 'react-router-dom'

export function LogoutConfirmModal() {
  const { user, isLogoutModalOpen, cancelLogout, confirmLogout } = useAuth()
  const navigate = useNavigate()

  const handleConfirm = () => {
    confirmLogout()
    navigate('/login', { replace: true })
  }

  return (
    <AnimatePresence>
      {isLogoutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="w-full max-w-sm rounded-2xl border border-[#CBD5E1] dark:border-[#13294B] bg-white dark:bg-[#060D1C] p-6 shadow-2xl space-y-5 text-[#0F172A] dark:text-[#F8FAFC]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-500 shrink-0">
                  <LogOut className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold">Log out of DocuMind AI?</h3>
                  <p className="text-xs text-[#475569] dark:text-[#94A3B8] mt-0.5">
                    Are you sure you want to log out{user?.email ? ` of ${user.email}` : ''}?
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={cancelLogout}
                className="h-7 w-7 rounded-lg shrink-0"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={cancelLogout}
                className="h-9 px-4 text-xs font-medium rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleConfirm}
                className="h-9 px-4 text-xs font-semibold rounded-xl bg-red-600 hover:bg-red-700 text-white border-0"
              >
                Log out
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
