import React from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

interface LoadingSpinnerProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: 'sm' | 'md' | 'lg' | 'xl'
  label?: string
}

const sizeClasses = {
  sm: 'w-4 h-4',
  md: 'w-6 h-6',
  lg: 'w-8 h-8',
  xl: 'w-12 h-12',
}

export function LoadingSpinner({
  size = 'md',
  label,
  className,
  ...props
}: LoadingSpinnerProps) {
  return (
    <div
      className={cn('flex flex-col items-center justify-center gap-2 text-neutral-400', className)}
      {...props}
    >
      <Loader2 className={cn('animate-spin text-[#7C3AED]', sizeClasses[size])} />
      {label && <span className="text-xs font-medium text-neutral-400">{label}</span>}
    </div>
  )
}
