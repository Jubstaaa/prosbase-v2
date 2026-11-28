import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'

import { RouterScrollRestoration } from './router-scroll-restoration.tsx'

afterEach(cleanup)

describe('RouterScrollRestoration', () => {
    test('scrolls to the top for a new page but not for a filter change in the query', async () => {
        const scrollTo = spyOn(window, 'scrollTo').mockImplementation(() => {})
        const router = createMemoryRouter(
            [{ element: <RouterScrollRestoration />, path: '*' }],
            { initialEntries: ['/pros'] }
        )
        render(<RouterProvider router={router} />)
        scrollTo.mockClear()

        await act(() => router.navigate('/pros?role=mid'))
        expect(scrollTo).not.toHaveBeenCalled()

        await act(() => router.navigate('/streams'))
        expect(scrollTo).toHaveBeenCalledTimes(1)
        scrollTo.mockRestore()
    })
})
