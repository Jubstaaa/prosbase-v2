import { useCallback, useRef, useState } from 'react'

export interface ConfirmRequest {
    title: string
    message: string
    confirmLabel?: string
}

/**
 * An awaitable stand-in for window.confirm that renders through DashboardConfirmDialog,
 * so the prompt gets the app's styling and the kit's focus handling.
 */
export function useConfirmDialog() {
    const [request, setRequest] = useState<ConfirmRequest | null>(null)
    const resolveRef = useRef<((confirmed: boolean) => void) | null>(null)

    const confirm = useCallback((next: ConfirmRequest) => {
        // A prompt still open is answered "no" rather than left hanging.
        resolveRef.current?.(false)
        setRequest(next)
        return new Promise<boolean>((resolve) => {
            resolveRef.current = resolve
        })
    }, [])

    const onSettle = useCallback((confirmed: boolean) => {
        resolveRef.current?.(confirmed)
        resolveRef.current = null
        setRequest(null)
    }, [])

    return { confirm, dialogProps: { request, onSettle } }
}
