import type { ReactNode } from 'react'

import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'
import { MemoryRouter, useLocation } from 'react-router'

import {
    useSearchParamsUpdate,
    useUrlParam,
    useUrlSearchText,
} from './url-state.ts'

afterEach(cleanup)

function inRouter(url: string) {
    return ({ children }: { children: ReactNode }) => (
        <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
    )
}

describe('useSearchParamsUpdate', () => {
    test('a change that leaves the query as it was adds no history entry', () => {
        const { result } = renderHook(
            () => ({
                location: useLocation(),
                update: useSearchParamsUpdate(),
            }),
            {
                wrapper: inRouter('/leaderboards?role=mid'),
            }
        )
        const before = result.current.location.key

        act(() => result.current.update(next => next.delete('region')))
        expect(result.current.location.key).toBe(before)

        act(() => result.current.update(next => next.set('region', 'KR')))
        expect(result.current.location.search).toBe('?role=mid&region=KR')
        expect(result.current.location.key).not.toBe(before)
    })

    test('two changes in the same tick both land', () => {
        const { result } = renderHook(
            () => ({
                location: useLocation(),
                update: useSearchParamsUpdate(),
            }),
            { wrapper: inRouter('/leaderboards') }
        )

        act(() => {
            result.current.update(next => next.set('role', 'mid'))
            result.current.update(next => next.set('region', 'KR'))
        })
        expect(result.current.location.search).toBe('?role=mid&region=KR')
    })
})

describe('useUrlParam', () => {
    test('reads the value from the address and writes changes back', () => {
        const { result } = renderHook(
            () => ({ location: useLocation(), param: useUrlParam('region') }),
            {
                wrapper: inRouter('/ghosts?region=KR&page=2'),
            }
        )
        expect(result.current.param[0]).toBe('KR')

        act(() => result.current.param[1]('EUW'))
        expect(result.current.location.search).toBe('?region=EUW&page=2')

        act(() => result.current.param[1](null))
        expect(result.current.location.search).toBe('?page=2')

        const before = result.current.location.key
        act(() => result.current.param[1](null))
        expect(result.current.location.key).toBe(before)
    })
})

describe('useUrlSearchText', () => {
    test('starts from the address and commits the typed text once typing pauses', async () => {
        const { result } = renderHook(
            () => ({
                location: useLocation(),
                search: useUrlSearchText('search', 20),
            }),
            {
                wrapper: inRouter('/pros?search=fa'),
            }
        )
        expect(result.current.search.text).toBe('fa')
        expect(result.current.search.committed).toBe('fa')

        act(() => result.current.search.setText('faker'))
        expect(result.current.search.text).toBe('faker')
        expect(result.current.search.committed).toBe('fa')

        await waitFor(() =>
            expect(result.current.location.search).toBe('?search=faker')
        )
        expect(result.current.search.committed).toBe('faker')

        act(() => result.current.search.setText(''))
        await waitFor(() => expect(result.current.location.search).toBe(''))
    })
})
