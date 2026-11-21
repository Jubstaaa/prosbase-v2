import { afterEach, describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

import { AsyncSelect } from './async-select.tsx'
import type { AsyncSelectLoadResult } from './async-select.utils.ts'

const RealIntersectionObserver = globalThis.IntersectionObserver

afterEach(() => {
    cleanup()
    globalThis.IntersectionObserver = RealIntersectionObserver
})

function renderSelect(loadOptions: (params: { page: number }) => Promise<AsyncSelectLoadResult>) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
        <QueryClientProvider client={queryClient}>
            <AsyncSelect
                queryKey={['test-options']}
                placeholder="Pick a player"
                value={null}
                onChange={() => {}}
                loadOptions={loadOptions}
            />
        </QueryClientProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: /Pick a player/ }))
}

describe('AsyncSelect', () => {
    test('says the options failed to load instead of reporting no results, and retries on request', async () => {
        let calls = 0
        renderSelect(() => {
            calls += 1
            if (calls === 1) return Promise.reject(new Error('Service unavailable'))
            return Promise.resolve([{ value: '1', label: 'Faker' }])
        })

        expect(await screen.findByText('Could not load options')).toBeTruthy()
        expect(screen.queryByText('No results')).toBeNull()

        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

        expect(await screen.findByRole('option', { name: 'Faker' })).toBeTruthy()
        expect(calls).toBe(2)
    })

    test('still reports an empty result as no results', async () => {
        renderSelect(() => Promise.resolve([]))

        expect(await screen.findByText('No results')).toBeTruthy()
    })

    test('a failed next page keeps the loaded options and offers to retry it instead of retrying by itself', async () => {
        // happy-dom lays nothing out, so the load-more sentinel is reported in view as soon as it is watched.
        globalThis.IntersectionObserver = class {
            constructor(private readonly callback: IntersectionObserverCallback) {}
            observe(target: Element) {
                queueMicrotask(() => this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as never))
            }
            disconnect() {}
            unobserve() {}
            takeRecords() {
                return []
            }
        } as unknown as typeof IntersectionObserver
        const pages: number[] = []
        let failNext = true
        renderSelect(({ page }) => {
            pages.push(page)
            if (page === 1) return Promise.resolve({ data: [{ value: '1', label: 'Faker' }], meta: { hasNextPage: true, page: 1 } })
            if (failNext) return Promise.reject(new Error('Service unavailable'))
            return Promise.resolve({ data: [{ value: '2', label: 'Chovy' }], meta: { hasNextPage: false, page: 2 } })
        })

        expect(await screen.findByText('Could not load more options')).toBeTruthy()
        expect(screen.getByRole('option', { name: 'Faker' })).toBeTruthy()
        await new Promise((resolve) => setTimeout(resolve, 50))
        expect(pages.filter((page) => page === 2)).toHaveLength(1)

        failNext = false
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        expect(await screen.findByRole('option', { name: 'Chovy' })).toBeTruthy()
    })
})
