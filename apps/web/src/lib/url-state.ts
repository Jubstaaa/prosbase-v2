import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useDebouncedCallback } from 'use-debounce'

type SetParam = (value: string | null) => void

// One filter kept in the address, so a filtered page can be shared and the back button steps
// through filter changes.
export function useUrlParam(key: string): [string | null, SetParam] {
    const [searchParams, setSearchParams] = useSearchParams()
    const set = useCallback<SetParam>(
        (value) =>
            setSearchParams((current) => {
                const next = new URLSearchParams(current)
                if (value) next.set(key, value)
                else next.delete(key)
                return next
            }),
        [key, setSearchParams],
    )
    return [searchParams.get(key), set]
}

// A search box backed by the address: the field follows every keystroke, the address (and so the
// query) only the text left once typing pauses. Committing replaces the history entry, so the back
// button skips the keystrokes.
export function useUrlSearchText(key: string, delayMs: number) {
    const [searchParams, setSearchParams] = useSearchParams()
    const committed = searchParams.get(key) ?? ''
    const [text, setTextState] = useState(committed)

    const commit = useDebouncedCallback((value: string) => {
        setSearchParams(
            (current) => {
                const next = new URLSearchParams(current)
                if (value) next.set(key, value)
                else next.delete(key)
                return next
            },
            { replace: true },
        )
    }, delayMs)

    const setText = useCallback(
        (value: string) => {
            setTextState(value)
            commit(value)
        },
        [commit],
    )

    // Back and forward change the address under the field; follow it unless typing is pending.
    const [seen, setSeen] = useState(committed)
    if (seen !== committed) {
        setSeen(committed)
        if (committed !== text && !commit.isPending()) setTextState(committed)
    }

    return { text, setText, committed }
}
