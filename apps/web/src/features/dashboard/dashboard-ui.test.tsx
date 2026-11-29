import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { DashboardListState } from './dashboard-ui.tsx'

const LIST = <ul>rows</ul>

describe('DashboardListState', () => {
    test('shows loading instead of the list while the first page loads', () => {
        const html = renderToStaticMarkup(
            <DashboardListState
                emptyMessage="Nothing here"
                isEmpty={false}
                isLoading>
                {LIST}
            </DashboardListState>
        )
        expect(html).toContain('Loading...')
        expect(html).not.toContain('rows')
    })

    test('shows the empty message for an empty list', () => {
        const html = renderToStaticMarkup(
            <DashboardListState
                emptyMessage="Nothing here"
                isEmpty
                isLoading={false}>
                {LIST}
            </DashboardListState>
        )
        expect(html).toContain('Nothing here')
        expect(html).not.toContain('rows')
    })

    test('shows nothing for an empty list when there is no empty message, as while an error explains it', () => {
        const html = renderToStaticMarkup(
            <DashboardListState emptyMessage={null} isEmpty isLoading={false}>
                {LIST}
            </DashboardListState>
        )
        expect(html).toBe('')
    })

    test('shows the list once loaded', () => {
        const html = renderToStaticMarkup(
            <DashboardListState
                emptyMessage="Nothing here"
                isEmpty={false}
                isLoading={false}>
                {LIST}
            </DashboardListState>
        )
        expect(html).toBe('<ul>rows</ul>')
    })
})
