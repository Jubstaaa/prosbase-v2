import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { ErrorMessage } from './error-message.tsx'

afterEach(() => {
    vi.restoreAllMocks()
    cleanup()
})

describe('ErrorMessage', () => {
    test('Try Again retries just the failed request when the page can', () => {
        const reload = vi
            .spyOn(window.location, 'reload')
            .mockImplementation(() => {})
        const onRetry = vi.fn(() => {})
        render(<ErrorMessage onRetry={onRetry} />)

        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))

        expect(onRetry).toHaveBeenCalledTimes(1)
        expect(reload).not.toHaveBeenCalled()
    })

    test('Try Again loads the page again when there is no request to retry', () => {
        const reload = vi
            .spyOn(window.location, 'reload')
            .mockImplementation(() => {})
        render(<ErrorMessage />)

        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))

        expect(reload).toHaveBeenCalledTimes(1)
    })
})
