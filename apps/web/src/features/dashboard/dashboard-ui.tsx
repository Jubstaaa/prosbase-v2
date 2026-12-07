import type { ReactNode } from 'react'

import { cn } from 'cn'

import type { ConfirmRequest } from '@/hooks/use-confirm-dialog.ts'

import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog.tsx'
import { Button } from '@/components/ui/button.tsx'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog.tsx'

export const dashboardCardClass =
    'rounded-2xl border border-white/5 bg-pb-graymid'
export const dashboardInsetCardClass =
    'rounded-xl border border-white/5 bg-pb-graydark'
export const dashboardInputClass =
    'w-full h-10 rounded-xl border border-white/5 bg-pb-graydark px-3 text-sm font-semibold text-white outline-none transition-colors placeholder:text-white/30 focus:border-brand-500/50 dark:bg-pb-graydark'
export const dashboardLabelClass =
    'block text-2xs font-black uppercase tracking-[0.18em] text-white/50'
export const dashboardHelperClass = 'text-sm text-white/50'

interface DashboardErrorProps {
    message?: null | string | undefined
    onRetry?: (() => void) | undefined
}

interface DashboardListStateProps {
    children: ReactNode

    emptyMessage: null | string
    isEmpty: boolean
    isLoading: boolean
}

interface DashboardModalProps {
    children: ReactNode
    description?: string
    footer?: ReactNode
    isOpen: boolean
    onClose: () => void
    size?: 'lg' | 'md' | 'sm' | 'xl'
    title: string
}

interface DashboardSectionProps {
    children: ReactNode
    className?: string
    description?: string
    title?: string

    titleLevel?: 'h1' | 'h2'
}

export function DashboardError({ message, onRetry }: DashboardErrorProps) {
    if (!message) return null

    return (
        <div
            className="flex items-center justify-between gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm font-semibold text-red-300"
            role="alert">
            <p>{message}</p>
            {onRetry && (
                <Button
                    className="text-red-200"
                    onClick={onRetry}
                    size="sm"
                    type="button"
                    variant="ghost">
                    Retry
                </Button>
            )}
        </div>
    )
}

export function DashboardListState({
    children,
    emptyMessage,
    isEmpty,
    isLoading,
}: DashboardListStateProps) {
    const status = isLoading ? 'Loading...' : isEmpty ? emptyMessage : undefined
    if (status === undefined) return children
    return (
        status && (
            <div className="py-12 text-center text-white/50">{status}</div>
        )
    )
}

export function DashboardSection({
    children,
    className,
    description,
    title,
    titleLevel: Title = 'h2',
}: DashboardSectionProps) {
    return (
        <div className={cn(dashboardCardClass, 'p-5 space-y-4', className)}>
            {(title || description) && (
                <div className="space-y-1">
                    {title && (
                        <Title className="text-base font-bold text-white">
                            {title}
                        </Title>
                    )}
                    {description && (
                        <p className={dashboardHelperClass}>{description}</p>
                    )}
                </div>
            )}
            {children}
        </div>
    )
}

const MODAL_MAX_WIDTH: Record<
    NonNullable<DashboardModalProps['size']>,
    string
> = {
    lg: 'max-w-3xl',
    md: 'max-w-xl',
    sm: 'max-w-md',
    xl: 'max-w-5xl',
}

interface DashboardConfirmDialogProps {
    onSettle: (confirmed: boolean) => void
    request: ConfirmRequest | null
}

export function DashboardConfirmDialog({
    onSettle,
    request,
}: DashboardConfirmDialogProps) {
    return (
        <AlertDialog
            onOpenChange={open => {
                if (!open) onSettle(false)
            }}
            open={request !== null}>
            <AlertDialogContent className="rounded-2xl border border-white/10 bg-pb-graymid shadow-2xl ring-0">
                <AlertDialogHeader>
                    <AlertDialogTitle className="text-lg font-bold text-white">
                        {request?.title}
                    </AlertDialogTitle>
                    <AlertDialogDescription className={dashboardHelperClass}>
                        {request?.message}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="mx-0 mb-0 rounded-none border-0 bg-transparent p-0">
                    <AlertDialogCancel
                        className="h-10 rounded-xl px-4 text-sm font-semibold text-white/60"
                        variant="ghost">
                        Cancel
                    </AlertDialogCancel>
                    <AlertDialogAction
                        className="h-10 rounded-xl px-4 text-sm font-bold"
                        onClick={() => {
                            onSettle(true)
                        }}
                        variant="destructive">
                        {request?.confirmLabel ?? 'Delete'}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}

export function DashboardModal({
    children,
    description,
    footer,
    isOpen,
    onClose,
    size = 'md',
    title,
}: DashboardModalProps) {
    return (
        <Dialog
            onOpenChange={open => {
                if (!open) onClose()
            }}
            open={isOpen}>
            <DialogContent
                aria-describedby={undefined}
                className={cn(
                    'flex max-h-[calc(100vh-2rem)] flex-col gap-0 overflow-hidden rounded-2xl border border-white/10 bg-pb-graymid p-0 shadow-2xl ring-0 sm:max-w-none',
                    MODAL_MAX_WIDTH[size]
                )}
                onInteractOutside={event => {
                    event.preventDefault()
                }}>
                <DialogHeader className="gap-1 border-b border-white/5 px-6 py-5 pr-16">
                    <DialogTitle className="text-lg font-bold text-white">
                        {title}
                    </DialogTitle>
                    {description && (
                        <p className={dashboardHelperClass}>{description}</p>
                    )}
                </DialogHeader>

                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5 text-base leading-normal text-white">
                    {children}
                </div>

                {footer ? (
                    <div className="flex justify-end gap-2 border-t border-white/5 px-6 py-4">
                        {footer}
                    </div>
                ) : null}
            </DialogContent>
        </Dialog>
    )
}
