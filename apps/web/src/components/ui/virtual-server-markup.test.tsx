import { describe, expect, test } from 'bun:test'
import { renderToString } from 'react-dom/server'

import { VirtualGrid } from './virtual-grid.tsx'
import { VirtualList } from './virtual-list.tsx'

const NAMES = ['Faker', 'Chovy', 'Caps']

describe('virtual lists on the server', () => {
    test('the grid renders its items into the markup', () => {
        const html = renderToString(
            <VirtualGrid
                columns={{ default: 3 }}
                estimateRowSize={100}
                items={NAMES}
                renderItem={name => <span>{name}</span>}
            />
        )
        for (const name of NAMES) expect(html).toContain(name)
    })

    test('the list renders its items into the markup', () => {
        const html = renderToString(
            <VirtualList
                estimateSize={100}
                items={NAMES}
                renderItem={name => <span>{name}</span>}
            />
        )
        for (const name of NAMES) expect(html).toContain(name)
    })
})
