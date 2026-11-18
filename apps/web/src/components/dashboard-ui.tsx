import { type ReactNode, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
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

interface DashboardErrorProps {
    message?: string | null
}

export function DashboardError({ message }: DashboardErrorProps) {
    if (!message) return null

    return (
        <p className="rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm font-semibold text-red-300">
            {message}
        </p>
    )
}

interface DashboardModalProps {
    isOpen: boolean
    onClose: () => void
    title: string
    description?: string
    size?: 'sm' | 'md' | 'lg' | 'xl'
    children: ReactNode
    footer?: ReactNode
}

export function DashboardModal({
    isOpen,
    onClose,
    title,
    description,
    size = 'md',
    children,
    footer,
}: DashboardModalProps) {
    useEffect(() => {
        if (!isOpen) return

        function onKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape') onClose()
        }

        document.addEventListener('keydown', onKeyDown)
        return () => document.removeEventListener('keydown', onKeyDown)
    }, [isOpen, onClose])

    if (!isOpen) return null

    const maxWidthClass = size === 'sm'
        ? 'max-w-md'
        : size === 'md'
            ? 'max-w-xl'
            : size === 'lg'
                ? 'max-w-3xl'
                : 'max-w-5xl'

    return createPortal(
        <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/70 p-4">
            <div
                className={cn(
                    'relative flex max-h-[calc(100vh-2rem)] w-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-pb-graymid shadow-2xl',
                    maxWidthClass,
                )}
                onMouseDown={(event) => event.stopPropagation()}
                onClick={(event) => event.stopPropagation()}
            >
                <button
                    type="button"
                    onClick={onClose}
                    className="absolute right-4 top-4 z-10 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 text-white/45 transition-colors hover:bg-white/10 hover:text-white"
                    aria-label="Close modal"
                >
                    <X className="h-4 w-4" />
                </button>

                <div className="border-b border-white/5 px-6 py-5 pr-16">
                    <div className="space-y-1">
                        <h2 className="text-lg font-bold text-white">{title}</h2>
                        {description && <p className={dashboardHelperClass}>{description}</p>}
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto px-6 py-5">
                    <div className="space-y-4">{children}</div>
                </div>

                {footer ? (
                    <div className="border-t border-white/5 px-6 py-4">
                        <div className="flex items-center justify-end gap-2">{footer}</div>
                    </div>
                ) : null}
            </div>
        </div>,
        document.body,
    )
}
