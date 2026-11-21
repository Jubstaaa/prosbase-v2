import { afterEach, describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

import { AsyncSelect } from './async-select.tsx'
import type { AsyncSelectLoadResult } from './async-select.utils.ts'

afterEach(cleanup)

function renderSelect(loadOptions: () => Promise<AsyncSelectLoadResult>) {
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
})
