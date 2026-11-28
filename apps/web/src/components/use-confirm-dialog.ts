import { useCallback, useRef, useState } from 'react'

export interface ConfirmRequest {
    confirmLabel?: string
    message: string
    title: string
}

export function useConfirmDialog() {
    const [request, setRequest] = useState<ConfirmRequest | null>(null)
    const resolveRef = useRef<((confirmed: boolean) => void) | null>(null)

    const confirm = useCallback((next: ConfirmRequest) => {
        resolveRef.current?.(false)
        setRequest(next)
        return new Promise<boolean>(resolve => {
            resolveRef.current = resolve
        })
    }, [])

    const onSettle = useCallback((confirmed: boolean) => {
        resolveRef.current?.(confirmed)
        resolveRef.current = null
        setRequest(null)
    }, [])

    return { confirm, dialogProps: { onSettle, request } }
}
