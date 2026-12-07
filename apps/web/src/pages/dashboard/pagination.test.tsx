import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { Pagination } from './pagination.tsx'

const render = (page: number, totalPages: number) =>
    renderToStaticMarkup(
        <Pagination onChange={() => {}} page={page} totalPages={totalPages} />
    )

const pageLabels = (html: string) =>
    [
        ...html.matchAll(
            /data-slot="pagination-item"><(?:button[^>]*>(\d+)<|span[^>]*data-slot="pagination-ellipsis")/g
        ),
    ].map(match => match[1] ?? '…')

describe('Pagination', () => {
    test('renders nothing for a single page', () => {
        expect(render(1, 1)).toBe('')
    })

    test('is a labelled navigation landmark with the current page marked', () => {
        const html = render(2, 3)
        expect(html).toContain('<nav aria-label="pagination"')
        expect(html).toMatch(/aria-current="page"[^>]*>2</)
        expect(html.match(/aria-current/g)).toHaveLength(1)
    })

    test('lists every page when there are few', () => {
        expect(pageLabels(render(1, 7))).toEqual([
            '1',
            '2',
            '3',
            '4',
            '5',
            '6',
            '7',
        ])
    })

    test('collapses distant pages into ellipses around the current one', () => {
        expect(pageLabels(render(10, 20))).toEqual([
            '1',
            '…',
            '9',
            '10',
            '11',
            '…',
            '20',
        ])
        expect(pageLabels(render(1, 20))).toEqual(['1', '2', '…', '20'])
    })

    test('disables previous on the first page and next on the last', () => {
        expect(render(1, 5)).toMatch(/aria-label="Previous page"[^>]*disabled/)
        expect(render(1, 5)).not.toMatch(/aria-label="Next page"[^>]*disabled/)
        expect(render(5, 5)).toMatch(/aria-label="Next page"[^>]*disabled/)
    })
})
