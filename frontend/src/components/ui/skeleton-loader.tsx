import React from 'react'
import { cn } from '@/lib/utils'

interface SkeletonLoaderProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'text' | 'circular' | 'rectangular' | 'card'
}

export function SkeletonLoader({
  className,
  variant = 'rectangular',
  ...props
}: SkeletonLoaderProps) {
  if (variant === 'card') {
    return (
      <div
        className={cn(
          'p-4 rounded-xl border border-[#262626] bg-[#121212] space-y-3 animate-pulse',
          className
        )}
        {...props}
      >
        <div className="h-4 w-2/3 bg-neutral-800 rounded" />
        <div className="h-3 w-full bg-neutral-800/70 rounded" />
        <div className="h-3 w-4/5 bg-neutral-800/70 rounded" />
      </div>
    )
  }

  return (
    <div
      className={cn(
        'animate-pulse bg-neutral-800',
        variant === 'text' && 'h-3 w-full rounded',
        variant === 'circular' && 'rounded-full',
        variant === 'rectangular' && 'rounded-lg',
        className
      )}
      {...props}
    />
  )
}
