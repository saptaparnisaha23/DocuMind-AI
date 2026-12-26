import { useHealthStatus } from '@/api/health'
import { cn } from '@/lib/utils'

export function BackendStatusIndicator() {
  const { data, isLoading, isError } = useHealthStatus(20000)

  let dotColor = 'bg-amber-400 animate-pulse'
  let label = 'Connecting...'
  let titleText = 'Connecting to DocuMind-AI backend...'
  let badgeStyle = 'border-[#262626] bg-[#111111] text-[#A1A1AA]'

  if (isLoading) {
    dotColor = 'bg-amber-400 animate-pulse'
    label = 'Connecting...'
  } else if (isError) {
    dotColor = 'bg-[#DC2626]'
    label = 'Offline'
    titleText = 'Backend is offline or unreachable'
    badgeStyle = 'border-[#DC2626]/30 bg-[#DC2626]/10 text-red-400'
  } else if (data?.success || data?.status === 'healthy') {
    dotColor = 'bg-[#8B7CF6] shadow-[0_0_8px_#8B7CF6]'
    label = 'AI Ready'
    titleText = `Backend active (${data.version || 'v1.0.0'})`
    badgeStyle = 'border-[#8B7CF6]/35 bg-[#24203D] text-[#8B7CF6]'
  }

  return (
    <div
      title={titleText}
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors shrink-0 select-none',
        badgeStyle
      )}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', dotColor)} />
      <span className="truncate">{label}</span>
    </div>
  )
}
