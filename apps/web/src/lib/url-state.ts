import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useDebouncedCallback } from 'use-debounce'

type SetParam = (value: null | string) => void
type UpdateSearchParams = (
    change: (next: URLSearchParams) => void,
    options?: { replace?: boolean }
) => void

export function useSearchParamsUpdate(): UpdateSearchParams {
    const [searchParams, setSearchParams] = useSearchParams()
    const pending = useRef<null | URLSearchParams>(null)
    useEffect(() => {
        pending.current = null
    }, [searchParams])
    return useCallback<UpdateSearchParams>(
        (change, options) => {
            const base = pending.current ?? searchParams
            const next = new URLSearchParams(base)
            change(next)
            if (next.toString() === base.toString()) return
            pending.current = next
            setSearchParams(next, options)
        },
        [searchParams, setSearchParams]
    )
}

export function useUrlParam(key: string): [null | string, SetParam] {
    const [searchParams] = useSearchParams()
    const update = useSearchParamsUpdate()
    const set = useCallback<SetParam>(
        value => {
            update(next => {
                if (value) next.set(key, value)
                else next.delete(key)
            })
        },
        [key, update]
    )
    return [searchParams.get(key), set]
}

export function useUrlSearchText(key: string, delayMs: number) {
    const [searchParams] = useSearchParams()
    const update = useSearchParamsUpdate()
    const committed = searchParams.get(key) ?? ''
    const [text, setTextState] = useState(committed)

    const commit = useDebouncedCallback((value: string) => {
        update(
            next => {
                if (value) next.set(key, value)
                else next.delete(key)
            },
            { replace: true }
        )
    }, delayMs)

    const setText = useCallback(
        (value: string) => {
            setTextState(value)
            commit(value)
        },
        [commit]
    )

    const [seen, setSeen] = useState(committed)
    if (seen !== committed) {
        setSeen(committed)
        if (committed !== text && !commit.isPending()) setTextState(committed)
    }

    return { committed, setText, text }
}
