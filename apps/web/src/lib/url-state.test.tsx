import { afterEach, describe, expect, test } from 'bun:test'
import type { ReactNode } from 'react'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'

import { useUrlParam, useUrlSearchText } from './url-state.ts'

afterEach(cleanup)

function inRouter(url: string) {
    return ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
}

describe('useUrlParam', () => {
    test('reads the value from the address and writes changes back', () => {
        const { result } = renderHook(() => ({ param: useUrlParam('region'), location: useLocation() }), {
            wrapper: inRouter('/ghosts?region=KR&page=2'),
        })
        expect(result.current.param[0]).toBe('KR')

        act(() => result.current.param[1]('EUW'))
        expect(result.current.location.search).toBe('?region=EUW&page=2')

        act(() => result.current.param[1](null))
        expect(result.current.location.search).toBe('?page=2')
    })
})

describe('useUrlSearchText', () => {
    test('starts from the address and commits the typed text once typing pauses', async () => {
        const { result } = renderHook(() => ({ search: useUrlSearchText('search', 20), location: useLocation() }), {
            wrapper: inRouter('/pros?search=fa'),
        })
        expect(result.current.search.text).toBe('fa')
        expect(result.current.search.committed).toBe('fa')

        act(() => result.current.search.setText('faker'))
        expect(result.current.search.text).toBe('faker')
        expect(result.current.search.committed).toBe('fa')

        await waitFor(() => expect(result.current.location.search).toBe('?search=faker'))
        expect(result.current.search.committed).toBe('faker')

        act(() => result.current.search.setText(''))
        await waitFor(() => expect(result.current.location.search).toBe(''))
    })
})
