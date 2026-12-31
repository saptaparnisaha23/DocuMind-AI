import { useHealthStatus } from '@/api/health'
import { cn } from '@/lib/utils'

export function BackendStatusIndicator() {
  const { data, isLoading, isError } = useHealthStatus(20000)

  let dotColor = 'bg-[#F5C451] animate-pulse'
  let label = 'Connecting'
  let titleText = 'Connecting to DocuMind AI backend...'
  let badgeStyle =
    'border-[#E5E7EB] dark:border-[#383838] bg-[#F8FAFC] dark:bg-[#242424] text-[#64748B] dark:text-[#C0C0C0]'

  if (isLoading) {
    dotColor = 'bg-[#F5C451] animate-pulse'
    label = 'Connecting'
  } else if (isError) {
    dotColor = 'bg-red-500'
    label = 'Offline'
    titleText = 'Backend is offline or unreachable'
    badgeStyle =
      'border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400'
  } else if (data?.success || data?.status === 'healthy') {
    dotColor = 'bg-emerald-500'
    label = 'AI Ready'
    titleText = `Backend active (${data.version || 'v1.0.0'})`
    badgeStyle =
      'border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#242424] text-[#171717] dark:text-[#F5F5F5]'
  }

  return (
    <div
      title={titleText}
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors shrink-0 select-none',
        badgeStyle
      )}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', dotColor)} />
      <span className="truncate">{label}</span>
    </div>
  )
}
