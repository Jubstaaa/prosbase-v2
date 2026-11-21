import type { ReactNode } from 'react'
import { AlertDialog, Button, Modal } from '@heroui/react'
import { cn } from '@/lib/cn.ts'
import type { ConfirmRequest } from '@/components/use-confirm-dialog.ts'

export const dashboardCardClass = 'rounded-2xl border border-white/5 bg-pb-graymid'
export const dashboardInsetCardClass = 'rounded-xl border border-white/5 bg-pb-graydark'
export const dashboardInputClass =
    'w-full h-10 rounded-xl border border-white/5 bg-pb-graydark px-3 text-sm font-semibold text-white outline-none transition-colors placeholder:text-white/30 focus:border-brand-500/50'
export const dashboardLabelClass = 'block text-2xs font-black uppercase tracking-[0.18em] text-white/50'
export const dashboardHelperClass = 'text-sm text-white/50'

interface DashboardSectionProps {
    title?: string
    /** h1 when the section is the whole page, as on the login screen. */
    titleLevel?: 'h1' | 'h2'
    description?: string
    className?: string
    children: ReactNode
}

export function DashboardSection({ title, titleLevel: Title = 'h2', description, className, children }: DashboardSectionProps) {
    return (
        <div className={cn(dashboardCardClass, 'p-5 space-y-4', className)}>
            {(title || description) && (
                <div className="space-y-1">
                    {title && <Title className="text-base font-bold text-white">{title}</Title>}
                    {description && <p className={dashboardHelperClass}>{description}</p>}
                </div>
            )}
            {children}
        </div>
    )
}

interface DashboardErrorProps {
    message?: string | null
    /** Shown as a Retry button when the failed request can be repeated. */
    onRetry?: () => void
}

export function DashboardError({ message, onRetry }: DashboardErrorProps) {
    if (!message) return null

    return (
        <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm font-semibold text-red-300"
        >
            <p>{message}</p>
            {onRetry && (
                <Button size="sm" variant="ghost" onPress={onRetry} className="text-red-200">
                    Retry
                </Button>
            )}
        </div>
    )
}

interface DashboardListStateProps {
    isLoading: boolean
    isEmpty: boolean
    /** Null while a load error already explains why the list is empty. */
    emptyMessage: string | null
    children: ReactNode
}

export function DashboardListState({ isLoading, isEmpty, emptyMessage, children }: DashboardListStateProps) {
    const status = isLoading ? 'Loading...' : isEmpty ? emptyMessage : undefined
    if (status === undefined) return children
    return status && <div className="py-12 text-center text-white/50">{status}</div>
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

const MODAL_MAX_WIDTH: Record<NonNullable<DashboardModalProps['size']>, string> = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-3xl',
    xl: 'max-w-5xl',
}

export function DashboardModal({ isOpen, onClose, title, description, size = 'md', children, footer }: DashboardModalProps) {
    return (
        // An outside click must not close it: the editors reset their form on close, and a misclick
        // on the dimmed area would throw away a half-done edit. Escape, the X and Cancel still close.
        <Modal.Backdrop
            isDismissable={false}
            isOpen={isOpen}
            onOpenChange={(open) => {
                if (!open) onClose()
            }}
            className="bg-black/70"
        >
            {/* The kit's container shrinks to its content from sm up; the dialog's max width sizes it instead. */}
            <Modal.Container placement="center" scroll="inside" className="sm:w-full sm:p-4">
                <Modal.Dialog
                    className={cn(
                        'max-h-[calc(100vh-2rem)] overflow-hidden rounded-2xl border border-white/10 bg-pb-graymid p-0 shadow-2xl',
                        MODAL_MAX_WIDTH[size],
                    )}
                >
                    <Modal.CloseTrigger
                        aria-label="Close modal"
                        className="right-4 top-4 z-10 size-9 rounded-xl bg-white/5 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
                    />

                    <Modal.Header className="gap-1 border-b border-white/5 px-6 py-5 pr-16">
                        <Modal.Heading className="text-lg font-bold text-white">{title}</Modal.Heading>
                        {description && <p className={dashboardHelperClass}>{description}</p>}
                    </Modal.Header>

                    <Modal.Body className="m-0 mt-0 space-y-4 px-6 py-5 text-base leading-normal text-white">{children}</Modal.Body>

                    {footer ? <Modal.Footer className="mt-0 border-t border-white/5 px-6 py-4">{footer}</Modal.Footer> : null}
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    )
}

interface DashboardConfirmDialogProps {
    request: ConfirmRequest | null
    onSettle: (confirmed: boolean) => void
}

export function DashboardConfirmDialog({ request, onSettle }: DashboardConfirmDialogProps) {
    return (
        <AlertDialog.Backdrop
            isOpen={request !== null}
            // Escape cancels, as it did with the window.confirm prompt this replaces.
            isKeyboardDismissDisabled={false}
            onOpenChange={(open) => {
                if (!open) onSettle(false)
            }}
            className="bg-black/70"
        >
            <AlertDialog.Container placement="center" size="sm">
                <AlertDialog.Dialog className="rounded-2xl border border-white/10 bg-pb-graymid shadow-2xl">
                    <AlertDialog.Header>
                        <AlertDialog.Heading className="text-lg font-bold text-white">{request?.title}</AlertDialog.Heading>
                    </AlertDialog.Header>
                    <AlertDialog.Body className={dashboardHelperClass}>{request?.message}</AlertDialog.Body>
                    <AlertDialog.Footer>
                        <Button
                            variant="ghost"
                            className="h-10 rounded-xl px-4 text-sm font-semibold text-white/60"
                            onPress={() => onSettle(false)}
                        >
                            Cancel
                        </Button>
                        <Button variant="danger" className="h-10 rounded-xl px-4 text-sm font-bold" onPress={() => onSettle(true)}>
                            {request?.confirmLabel ?? 'Delete'}
                        </Button>
                    </AlertDialog.Footer>
                </AlertDialog.Dialog>
            </AlertDialog.Container>
        </AlertDialog.Backdrop>
    )
}
