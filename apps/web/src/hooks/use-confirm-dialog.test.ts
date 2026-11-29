import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { useConfirmDialog } from './use-confirm-dialog.ts'

afterEach(cleanup)

const DELETE = {
    confirmLabel: 'Delete',
    message: 'Delete Faker?',
    title: 'Delete player',
}

describe('useConfirmDialog', () => {
    test('shows the request and resolves with the answer, then closes', async () => {
        const { result } = renderHook(() => useConfirmDialog())
        expect(result.current.dialogProps.request).toBeNull()

        let answer: Promise<boolean> = Promise.resolve(false)
        act(() => {
            answer = result.current.confirm(DELETE)
        })
        expect(result.current.dialogProps.request).toEqual(DELETE)

        act(() => result.current.dialogProps.onSettle(true))

        expect(await answer).toBe(true)
        expect(result.current.dialogProps.request).toBeNull()
    })

    test('a second prompt answers the one still open with "no"', async () => {
        const { result } = renderHook(() => useConfirmDialog())

        let first: Promise<boolean> = Promise.resolve(true)
        let second: Promise<boolean> = Promise.resolve(false)
        act(() => {
            first = result.current.confirm(DELETE)
        })
        act(() => {
            second = result.current.confirm({
                message: 'Merge players?',
                title: 'Merge',
            })
        })

        expect(await first).toBe(false)
        expect(result.current.dialogProps.request?.title).toBe('Merge')
        act(() => result.current.dialogProps.onSettle(true))
        expect(await second).toBe(true)
    })
})
