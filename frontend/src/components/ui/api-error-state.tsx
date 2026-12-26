import React from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from './button'
import { cn } from '@/lib/utils'

interface ApiErrorStateProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string
  message?: string
  onRetry?: () => void
  isRetrying?: boolean
}

export function ApiErrorState({
  title = 'Failed to load data',
  message = 'An error occurred while communicating with the backend API.',
  onRetry,
  isRetrying = false,
  className,
  ...props
}: ApiErrorStateProps) {
  return (
    <div
      className={cn(
        'p-6 rounded-xl border border-red-500/20 bg-red-950/10 text-center flex flex-col items-center justify-center gap-3 max-w-md mx-auto my-4',
        className
      )}
      {...props}
    >
      <div className="w-10 h-10 rounded-full bg-red-500/10 text-red-400 flex items-center justify-center shrink-0">
        <AlertTriangle className="w-5 h-5" />
      </div>
      <div>
        <h4 className="text-sm font-semibold text-neutral-200">{title}</h4>
        <p className="text-xs text-neutral-400 mt-1 max-w-xs">{message}</p>
      </div>
      {onRetry && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          disabled={isRetrying}
          className="mt-2 text-xs border-[#333333] hover:border-red-500/40 text-neutral-300 hover:text-white"
        >
          <RefreshCw className={cn('w-3.5 h-3.5 mr-1.5', isRetrying && 'animate-spin')} />
          {isRetrying ? 'Retrying...' : 'Try Again'}
        </Button>
      )}
    </div>
  )
}
