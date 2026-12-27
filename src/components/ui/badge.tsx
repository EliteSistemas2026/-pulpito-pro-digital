import * as React from 'react'
import { cn } from '@/lib/utils'

export function Badge({ className, variant = 'default', ...props }: React.HTMLAttributes<HTMLSpanElement> & {
  variant?: 'default' | 'gold' | 'secondary' | 'outline' | 'success' | 'warning' | 'destructive'
}) {
  const styles = {
    default: 'bg-primary text-primary-foreground',
    gold: 'bg-accent text-accent-foreground border border-gold/30',
    secondary: 'bg-secondary text-secondary-foreground',
    outline: 'border border-border text-foreground',
    success: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
    warning: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
    destructive: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  }
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium', styles[variant], className)} {...props} />
}
