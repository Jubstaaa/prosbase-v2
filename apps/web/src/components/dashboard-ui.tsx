import type { ReactNode } from 'react'
import { cn } from '@/lib/utils.ts'

export const dashboardCardClass = 'rounded-2xl border border-white/5 bg-pb-graymid'
export const dashboardInsetCardClass = 'rounded-xl border border-white/5 bg-pb-graydark'
export const dashboardInputClass = 'w-full h-10 rounded-xl border border-white/5 bg-pb-graydark px-3 text-sm font-semibold text-white outline-none transition-colors placeholder:text-white/30 focus:border-brand-500/50'
export const dashboardSelectClass = dashboardInputClass
export const dashboardLabelClass = 'block text-[11px] font-black uppercase tracking-[0.18em] text-white/45'
export const dashboardHelperClass = 'text-sm text-white/50'

interface DashboardSectionProps {
    title?: string
    description?: string
    className?: string
    children: ReactNode
}

export function DashboardSection({ title, description, className, children }: DashboardSectionProps) {
    return (
        <div className={cn(dashboardCardClass, 'p-5 space-y-4', className)}>
            {(title || description) && (
                <div className="space-y-1">
                    {title && <h2 className="text-base font-bold text-white">{title}</h2>}
                    {description && <p className={dashboardHelperClass}>{description}</p>}
                </div>
            )}
            {children}
        </div>
    )
}
