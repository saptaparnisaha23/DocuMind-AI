import React from 'react'
import { FolderOpen } from 'lucide-react'
import { Button } from './button'
import { cn } from '@/lib/utils'

interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: React.ReactNode
  title: string
  description?: string
  actionLabel?: string
  onAction?: () => void
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'p-8 rounded-2xl border border-[#262626] bg-[#151515] text-center flex flex-col items-center justify-center gap-3 max-w-sm mx-auto my-6',
        className
      )}
      {...props}
    >
      <div className="w-12 h-12 rounded-2xl bg-[#1D1D1D] border border-[#262626] text-white flex items-center justify-center shrink-0">
        {icon || <FolderOpen className="w-6 h-6 text-white" />}
      </div>
      <div>
        <h4 className="text-base sm:text-lg font-semibold text-white leading-snug">{title}</h4>
        {description && <p className="text-sm text-[#A1A1AA] mt-1.5 leading-relaxed">{description}</p>}
      </div>
      {actionLabel && onAction && (
        <Button
          size="sm"
          onClick={onAction}
          className="mt-2 text-sm sm:text-base bg-white text-black hover:bg-[#F4F4F5] font-semibold border-0 rounded-xl"
        >
          {actionLabel}
        </Button>
      )}

    </div>
  )
}
