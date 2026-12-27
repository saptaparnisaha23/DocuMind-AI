import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Brain,
  Eye,
  EyeOff,
  Loader2,
  Sun,
  Moon,
  X,
  AlertCircle,
  UserPlus,
  ChevronRight,
  ArrowLeft,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/context/AuthContext'
import { useTheme } from '@/components/providers/ThemeProvider'
import { useToast } from '@/components/ui/toast'
import {
  fetchProviderAccounts,
  requestPasswordResetOtp,
  verifyResetOtp,
  resetPasswordWithOtp,
  type AuthUser,
} from '@/api/auth'

type AuthMode = 'signin' | 'signup'
type OAuthProvider = 'google' | 'github'

export default function AuthPage({ initialMode = 'signin' }: { initialMode?: AuthMode }) {
  const navigate = useNavigate()
  const { login, register, loginWithOAuth, loginWithGoogleToken } = useAuth()
  const { theme, setTheme } = useTheme()
  const { toast } = useToast()

  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [step, setStep] = useState<'email' | 'password'>('email')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Account Chooser Modal (Google / GitHub)
  const [oauthModal, setOauthModal] = useState<OAuthProvider | null>(null)
  const [savedAccounts, setSavedAccounts] = useState<AuthUser[]>([])
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(false)
  const [showNewAccountForm, setShowNewAccountForm] = useState(false)
  const [oauthEmail, setOauthEmail] = useState('')
  const [oauthName, setOauthName] = useState('')
  const [isOauthSubmitting, setIsOauthSubmitting] = useState(false)

  // Forgot Password / OTP Reset state
  const [forgotMode, setForgotMode] = useState<'none' | 'request' | 'verify' | 'reset'>('none')
  const [resetEmail, setResetEmail] = useState('')
  const [resetOtp, setResetOtp] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null)
  const [isResetting, setIsResetting] = useState(false)

  const handleContinueEmail = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    if (!email.trim().includes('@') || !email.trim().includes('.')) {
      setErrorMsg('Please enter a valid email address.')
      return
    }
    setStep('password')
  }

  const handleSubmitAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    if (mode === 'signup' && name.trim().length < 2) {
      setErrorMsg('Please enter your full name (at least 2 characters).')
      return
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.')
      return
    }

    setIsSubmitting(true)
    try {
      if (mode === 'signin') {
        await login(email.trim(), password)
        toast.success('Welcome back', 'Signed in to DocuMind AI.')
      } else {
        await register(name.trim(), email.trim(), password)
        toast.success('Account Created', 'Welcome to DocuMind AI!')
      }
      navigate('/', { replace: true })
    } catch (err: any) {
      setErrorMsg(err?.message || 'Authentication failed. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const openAccountChooser = async (provider: OAuthProvider) => {
    setErrorMsg(null)
    const demoEmail = provider === 'google' ? 'demo@gmail.com' : 'demo@github.com'
    await loginWithOAuth(provider, demoEmail, 'Demo User')
    toast.success(
      `Signed in with ${provider === 'google' ? 'Google' : 'GitHub'}`,
      'Welcome, Demo User!'
    )
    navigate('/', { replace: true })
  }

  const handlePickAccount = async (acc: AuthUser) => {
    if (!oauthModal) return
    setIsOauthSubmitting(true)
    try {
      await loginWithOAuth(oauthModal, acc.email, acc.name)
      toast.success(
        `Signed in with ${oauthModal === 'google' ? 'Google' : 'GitHub'}`,
        `Welcome back, ${acc.name}!`
      )
      setOauthModal(null)
      navigate('/', { replace: true })
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to sign in with selected account.')
    } finally {
      setIsOauthSubmitting(false)
    }
  }

  const handleOAuthNewAccount = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!oauthModal) return
    if (!oauthEmail.trim().includes('@')) {
      setErrorMsg('Please enter a valid email address.')
      return
    }
    setIsOauthSubmitting(true)
    setErrorMsg(null)
    try {
      await loginWithOAuth(oauthModal, oauthEmail.trim(), oauthName.trim() || undefined)
      toast.success(
        `Signed in with ${oauthModal === 'google' ? 'Google' : 'GitHub'}`,
        `Welcome, ${oauthName.trim() || oauthEmail.trim()}!`
      )
      setOauthModal(null)
      navigate('/', { replace: true })
    } catch (err: any) {
      setErrorMsg(err?.message || 'Social sign-in failed.')
    } finally {
      setIsOauthSubmitting(false)
    }
  }

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode)
    setForgotMode('none')
    setErrorMsg(null)
    setPassword('')
  }

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setDevOtpHint(null)
    if (!resetEmail.trim().includes('@')) {
      setErrorMsg('Please enter a valid email address.')
      return
    }
    setIsResetting(true)
    try {
      const res = await requestPasswordResetOtp(resetEmail.trim())
      if (res.dev_otp) {
        setDevOtpHint(res.dev_otp)
      }
      toast.success('OTP Generated', res.message)
      setForgotMode('verify')
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to send OTP.')
    } finally {
      setIsResetting(false)
    }
  }

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    if (resetOtp.trim().length !== 6) {
      setErrorMsg('Please enter the 6-digit OTP.')
      return
    }
    setIsResetting(true)
    try {
      const res = await verifyResetOtp({
        email: resetEmail.trim(),
        otp: resetOtp.trim(),
      })
      toast.success('OTP Verified', res.message || 'Now set your new password.')
      setDevOtpHint(null)
      setNewPassword('')
      setConfirmNewPassword('')
      setForgotMode('reset')
    } catch (err: any) {
      setErrorMsg(err?.message || 'Invalid or expired OTP.')
    } finally {
      setIsResetting(false)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    if (newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters.')
      return
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMsg('Passwords do not match.')
      return
    }
    setIsResetting(true)
    try {
      await resetPasswordWithOtp({
        email: resetEmail.trim(),
        otp: resetOtp.trim(),
        new_password: newPassword,
      })
      await login(resetEmail.trim(), newPassword)
      toast.success('Password Updated', 'Your password has been changed and you are now signed in.')
      setResetOtp('')
      setNewPassword('')
      setConfirmNewPassword('')
      setDevOtpHint(null)
      setForgotMode('none')
      navigate('/', { replace: true })
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to reset password.')
    } finally {
      setIsResetting(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-between p-6 bg-[#F3F6FA] dark:bg-[#000000] text-[#0F172A] dark:text-[#F8FAFC] relative transition-colors duration-200">
      {/* Subtle Top Bar */}
      <header className="w-full max-w-6xl mx-auto flex items-center justify-between z-10">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#1E3A8A] dark:bg-[#1E40AF] text-white flex items-center justify-center shadow-md shadow-[#1E40AF]/25">
            <Brain className="w-5 h-5" />
          </div>
          <span className="text-base font-bold tracking-tight">DocuMind AI</span>
        </div>

        <Button
          variant="outline"
          size="icon"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="h-9 w-9 rounded-xl bg-white dark:bg-[#060D1C] border-[#CBD5E1] dark:border-[#13294B]"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-[#1E3A8A]" />
          )}
        </Button>
      </header>

      {/* Centered ChatGPT-Style Auth Container */}
      <main className="w-full max-w-[380px] mx-auto my-auto py-10 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="space-y-6"
        >
          <div className="text-center space-y-1.5">
            <h1 className="text-3xl font-bold tracking-tight">
              {forgotMode === 'reset'
                ? 'Set new password'
                : forgotMode !== 'none'
                ? 'Reset your password'
                : mode === 'signin'
                ? 'Welcome back'
                : 'Create your account'}
            </h1>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
              {forgotMode === 'reset'
                ? `OTP verified for ${resetEmail}. Choose your new password.`
                : forgotMode === 'verify'
                ? `Enter the 6-digit OTP sent to ${resetEmail}`
                : forgotMode === 'request'
                ? 'We will send a 6-digit OTP to verify your email'
                : mode === 'signin'
                ? 'Log in to your DocuMind AI workspace'
                : 'Sign up to analyze, search, and compare documents'}
            </p>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-500 dark:text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {forgotMode === 'request' ? (
            <form onSubmit={handleRequestOtp} className="space-y-3.5">
              <Input
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="Enter your registered Gmail / email"
                className="h-12 rounded-full px-5 text-sm bg-white dark:bg-[#060D1C] border-[#CBD5E1] dark:border-[#13294B]"
                required
                autoFocus
              />
              <Button
                type="submit"
                disabled={isResetting}
                className="w-full h-12 rounded-full text-sm font-semibold bg-[#1E3A8A] hover:bg-[#1D4ED8] dark:bg-[#1E40AF] dark:hover:bg-[#1D4ED8] text-white"
              >
                {isResetting ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending OTP...
                  </span>
                ) : (
                  'Send OTP to Email'
                )}
              </Button>
              <button
                type="button"
                onClick={() => {
                  setForgotMode('none')
                  setErrorMsg(null)
                }}
                className="w-full text-center text-xs text-[#1E3A8A] dark:text-[#60A5FA] font-medium hover:underline"
              >
                Back to Log in
              </button>
            </form>
          ) : forgotMode === 'verify' ? (
            <form onSubmit={handleVerifyOtp} className="space-y-3.5">
              {devOtpHint && (
                <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-3.5 py-2.5 text-xs text-blue-600 dark:text-blue-300">
                  SMTP is not configured on this server. Your 6-digit OTP is:{' '}
                  <span className="font-mono font-bold tracking-widest">{devOtpHint}</span>
                </div>
              )}
              <Input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={resetOtp}
                onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 6-digit OTP"
                className="h-12 rounded-full px-5 text-sm tracking-widest text-center font-mono bg-white dark:bg-[#060D1C] border-[#CBD5E1] dark:border-[#13294B]"
                required
                autoFocus
              />
              <Button
                type="submit"
                disabled={isResetting}
                className="w-full h-12 rounded-full text-sm font-semibold bg-[#1E3A8A] hover:bg-[#1D4ED8] dark:bg-[#1E40AF] dark:hover:bg-[#1D4ED8] text-white"
              >
                {isResetting ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Verifying OTP...
                  </span>
                ) : (
                  'Verify OTP'
                )}
              </Button>
              <div className="flex items-center justify-between text-xs px-2">
                <button
                  type="button"
                  onClick={() => setForgotMode('request')}
                  className="text-[#475569] dark:text-[#94A3B8] hover:underline"
                >
                  Resend OTP
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode('none')
                    setErrorMsg(null)
                  }}
                  className="text-[#1E3A8A] dark:text-[#60A5FA] font-medium hover:underline"
                >
                  Back to Log in
                </button>
              </div>
            </form>
          ) : forgotMode === 'reset' ? (
            <form onSubmit={handleResetPassword} className="space-y-3.5">
              <div className="relative">
                <Input
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min. 6 characters)"
                  className="h-12 rounded-full pl-5 pr-11 text-sm bg-white dark:bg-[#060D1C] border-[#CBD5E1] dark:border-[#13294B]"
                  required
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <Input
                type={showNewPassword ? 'text' : 'password'}
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Confirm new password"
                className="h-12 rounded-full px-5 text-sm bg-white dark:bg-[#060D1C] border-[#CBD5E1] dark:border-[#13294B]"
                required
              />
              <Button
                type="submit"
                disabled={isResetting}
                className="w-full h-12 rounded-full text-sm font-semibold bg-[#1E3A8A] hover:bg-[#1D4ED8] dark:bg-[#1E40AF] dark:hover:bg-[#1D4ED8] text-white"
              >
                {isResetting ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Updating password...
                  </span>
                ) : (
                  'Change Password & Log in'
                )}
              </Button>
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode('none')
                    setErrorMsg(null)
                  }}
                  className="text-xs text-[#1E3A8A] dark:text-[#60A5FA] font-medium hover:underline"
                >
                  Back to Log in
                </button>
              </div>
            </form>
          ) : step === 'email' ? (
            <form onSubmit={handleSubmitAuth} className="space-y-3.5">
              {mode === 'signup' && (
                <Input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="h-12 rounded-full px-5 text-sm bg-white dark:bg-[#060D1C] border-[#CBD5E1] dark:border-[#13294B]"
                  required
                />
              )}
              <div>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="h-12 rounded-full px-5 text-sm bg-white dark:bg-[#060D1C] border-[#CBD5E1] dark:border-[#13294B]"
                  required
                  autoFocus
                />
              </div>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="h-12 rounded-full pl-5 pr-11 text-sm bg-white dark:bg-[#060D1C] border-[#CBD5E1] dark:border-[#13294B]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-12 rounded-full text-sm font-semibold bg-[#1E3A8A] hover:bg-[#1D4ED8] dark:bg-[#1E40AF] dark:hover:bg-[#1D4ED8] text-white"
              >
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {mode === 'signin' ? 'Signing in...' : 'Creating account...'}
                  </span>
                ) : mode === 'signin' ? (
                  'Sign In'
                ) : (
                  'Sign Up'
                )}
              </Button>
              {mode === 'signin' && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(email.trim())
                      setErrorMsg(null)
                      setForgotMode('request')
                    }}
                    className="text-xs text-[#1E3A8A] dark:text-[#60A5FA] hover:underline font-medium"
                  >
                    Forgot password?
                  </button>
                </div>
              )}
            </form>
          ) : (
            /* Step 2: Password (+ Full Name if Sign Up) */
            <form onSubmit={handleSubmitAuth} className="space-y-3.5">
              <div className="flex items-center justify-between h-11 px-4 rounded-full border border-[#CBD5E1] dark:border-[#13294B] bg-white dark:bg-[#060D1C] text-xs">
                <span className="truncate font-medium">{email}</span>
                <button
                  type="button"
                  onClick={() => {
                    setStep('email')
                    setErrorMsg(null)
                  }}
                  className="text-[#1E3A8A] dark:text-[#60A5FA] font-semibold hover:underline shrink-0 ml-2"
                >
                  Edit
                </button>
              </div>

              {mode === 'signup' && (
                <Input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="h-12 rounded-full px-5 text-sm bg-white dark:bg-[#060D1C] border-[#CBD5E1] dark:border-[#13294B]"
                  required
                  autoFocus
                />
              )}

              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? 'Password (min. 6 characters)' : 'Password'}
                  className="h-12 rounded-full pl-5 pr-11 text-sm bg-white dark:bg-[#060D1C] border-[#CBD5E1] dark:border-[#13294B]"
                  required
                  autoFocus={mode === 'signin'}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-12 rounded-full text-sm font-semibold bg-[#1E3A8A] hover:bg-[#1D4ED8] dark:bg-[#1E40AF] dark:hover:bg-[#1D4ED8] text-white"
              >
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {mode === 'signin' ? 'Signing in...' : 'Creating account...'}
                  </span>
                ) : mode === 'signin' ? (
                  'Log in'
                ) : (
                  'Create account'
                )}
              </Button>

              {mode === 'signin' && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(email)
                      setResetOtp('')
                      setNewPassword('')
                      setDevOtpHint(null)
                      setErrorMsg(null)
                      setForgotMode('request')
                    }}
                    className="text-xs text-[#1E3A8A] dark:text-[#60A5FA] font-medium hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
              )}
            </form>
          )}

          {/* Switch Sign In <-> Create Account */}
          <p className="text-center text-xs text-[#475569] dark:text-[#94A3B8]">
            {mode === 'signin' ? (
              <>
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="text-[#1E3A8A] dark:text-[#60A5FA] font-semibold hover:underline"
                >
                  Sign up
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="text-[#1E3A8A] dark:text-[#60A5FA] font-semibold hover:underline"
                >
                  Log in
                </button>
              </>
            )}
          </p>

          {/* OR Divider */}
          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[#CBD5E1] dark:border-[#13294B]" />
            <span className="shrink-0 mx-3 text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
              OR
            </span>
            <div className="flex-grow border-t border-[#CBD5E1] dark:border-[#13294B]" />
          </div>

          {/* Stacked Social Buttons (ChatGPT Style) */}
          <div className="space-y-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => void openAccountChooser('google')}
              className="w-full h-12 rounded-full text-sm font-medium flex items-center justify-start px-5 gap-3 bg-white dark:bg-[#060D1C] hover:bg-[#F1F5F9] dark:hover:bg-[#0B1832] border-[#CBD5E1] dark:border-[#13294B]"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>Continue with Google</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => void openAccountChooser('github')}
              className="w-full h-12 rounded-full text-sm font-medium flex items-center justify-start px-5 gap-3 bg-white dark:bg-[#060D1C] hover:bg-[#F1F5F9] dark:hover:bg-[#0B1832] border-[#CBD5E1] dark:border-[#13294B]"
            >
              <svg className="w-5 h-5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z" />
              </svg>
              <span>Continue with GitHub</span>
            </Button>
          </div>
        </motion.div>
      </main>

      <footer className="text-center text-[11px] text-[#64748B]">
        DocuMind AI · Secure Document Intelligence Workspace
      </footer>

      {/* Google / GitHub Account Chooser Modal */}
      <AnimatePresence>
        {oauthModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-sm rounded-2xl border border-[#CBD5E1] dark:border-[#13294B] bg-white dark:bg-[#060D1C] p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#CBD5E1] dark:border-[#13294B] pb-3">
                <div>
                  <h3 className="text-sm font-semibold">
                    {showNewAccountForm ? 'Add account' : 'Choose an account'}
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    to continue to DocuMind AI via {oauthModal === 'google' ? 'Google' : 'GitHub'}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setOauthModal(null)}
                  className="h-7 w-7 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              {isLoadingAccounts ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#64748B]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading accounts...</span>
                </div>
              ) : !showNewAccountForm ? (
                <div className="space-y-2">
                  <div className="max-h-56 overflow-y-auto space-y-1.5">
                    {savedAccounts.map((acc) => {
                      const init = acc.name
                        .split(' ')
                        .map((p) => p[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          disabled={isOauthSubmitting}
                          onClick={() => void handlePickAccount(acc)}
                          className="w-full flex items-center justify-between p-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#13294B] bg-[#F8FAFC] dark:bg-[#0B1832] hover:bg-[#EFF6FF] dark:hover:bg-[#13294B] transition-colors text-left"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-[#1E3A8A] dark:bg-[#1E40AF] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                              {init}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold truncate">{acc.name}</p>
                              <p className="text-[11px] text-[#64748B] truncate">{acc.email}</p>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" />
                        </button>
                      )
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowNewAccountForm(true)}
                    className="w-full flex items-center gap-3 p-2.5 rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#13294B] hover:bg-[#F1F5F9] dark:hover:bg-[#0B1832] text-xs font-medium transition-colors"
                  >
                    <div className="w-8 h-8 rounded-full bg-[#E9EFF7] dark:bg-[#030712] flex items-center justify-center shrink-0">
                      <UserPlus className="w-4 h-4 text-[#1E3A8A] dark:text-[#60A5FA]" />
                    </div>
                    <span>Use another {oauthModal === 'google' ? 'Google' : 'GitHub'} account</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleOAuthNewAccount} className="space-y-3">
                  {savedAccounts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowNewAccountForm(false)}
                      className="inline-flex items-center gap-1 text-[11px] text-[#1E3A8A] dark:text-[#60A5FA] hover:underline"
                    >
                      <ArrowLeft className="w-3 h-3" />
                      Back to saved accounts
                    </button>
                  )}
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                      {oauthModal === 'google' ? 'Google Email' : 'GitHub Email'}
                    </label>
                    <Input
                      type="email"
                      value={oauthEmail}
                      onChange={(e) => setOauthEmail(e.target.value)}
                      placeholder={oauthModal === 'google' ? 'you@gmail.com' : 'you@users.noreply.github.com'}
                      className="h-10 text-xs"
                      required
                      autoFocus
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                      Full Name
                    </label>
                    <Input
                      type="text"
                      value={oauthName}
                      onChange={(e) => setOauthName(e.target.value)}
                      placeholder="Your Name"
                      className="h-10 text-xs"
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={isOauthSubmitting}
                    className="w-full h-10 text-xs font-semibold bg-[#1E3A8A] hover:bg-[#1D4ED8] dark:bg-[#1E40AF] dark:hover:bg-[#1D4ED8] text-white rounded-xl"
                  >
                    {isOauthSubmitting ? 'Connecting...' : 'Continue'}
                  </Button>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
