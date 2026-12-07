import type { ReactNode } from 'react'

import { AlertDialog, Modal } from '@heroui/react'
import { cn } from 'cn'

import type { ConfirmRequest } from '@/hooks/use-confirm-dialog.ts'

import { Button } from '@/components/ui/button.tsx'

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
        <AlertDialog.Backdrop
            className="bg-black/70"

            isKeyboardDismissDisabled={false}
            isOpen={request !== null}
            onOpenChange={open => {
                if (!open) onSettle(false)
            }}>
            <AlertDialog.Container placement="center" size="sm">
                <AlertDialog.Dialog className="rounded-2xl border border-white/10 bg-pb-graymid shadow-2xl">
                    <AlertDialog.Header>
                        <AlertDialog.Heading className="text-lg font-bold text-white">
                            {request?.title}
                        </AlertDialog.Heading>
                    </AlertDialog.Header>
                    <AlertDialog.Body className={dashboardHelperClass}>
                        {request?.message}
                    </AlertDialog.Body>
                    <AlertDialog.Footer>
                        <Button
                            className="h-10 rounded-xl px-4 text-sm font-semibold text-white/60"
                            onClick={() => {
                                onSettle(false)
                            }}
                            type="button"
                            variant="ghost">
                            Cancel
                        </Button>
                        <Button
                            className="h-10 rounded-xl px-4 text-sm font-bold"
                            onClick={() => {
                                onSettle(true)
                            }}
                            type="button"
                            variant="destructive">
                            {request?.confirmLabel ?? 'Delete'}
                        </Button>
                    </AlertDialog.Footer>
                </AlertDialog.Dialog>
            </AlertDialog.Container>
        </AlertDialog.Backdrop>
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
        <Modal.Backdrop
            className="bg-black/70"
            isDismissable={false}
            isOpen={isOpen}
            onOpenChange={open => {
                if (!open) onClose()
            }}>
            <Modal.Container
                className="sm:w-full sm:p-4"
                placement="center"
                scroll="inside">
                <Modal.Dialog
                    className={cn(
                        'max-h-[calc(100vh-2rem)] overflow-hidden rounded-2xl border border-white/10 bg-pb-graymid p-0 shadow-2xl',
                        MODAL_MAX_WIDTH[size]
                    )}>
                    <Modal.CloseTrigger
                        aria-label="Close modal"
                        className="right-4 top-4 z-10 size-9 rounded-xl bg-white/5 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
                    />

                    <Modal.Header className="gap-1 border-b border-white/5 px-6 py-5 pr-16">
                        <Modal.Heading className="text-lg font-bold text-white">
                            {title}
                        </Modal.Heading>
                        {description && (
                            <p className={dashboardHelperClass}>
                                {description}
                            </p>
                        )}
                    </Modal.Header>

                    <Modal.Body className="m-0 mt-0 space-y-4 px-6 py-5 text-base leading-normal text-white">
                        {children}
                    </Modal.Body>

                    {footer ? (
                        <Modal.Footer className="mt-0 border-t border-white/5 px-6 py-4">
                            {footer}
                        </Modal.Footer>
                    ) : null}
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    )
}
