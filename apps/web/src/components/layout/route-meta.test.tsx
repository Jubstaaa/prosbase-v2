import type { RouteMeta as Meta } from '@prosbase/shared/api'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'

import { metaQueryKey } from '@/lib/document-meta.ts'

import RouteMeta from './route-meta.tsx'

const META: Meta = {
    canonical: 'https://prosbase.com/player/faker',
    description: 'Pro player',
    ogImage: 'https://prosbase.com/og/default.png',
    ogType: 'profile',
    title: 'Faker',
}

function head(meta: Meta) {
    const client = new QueryClient()
    client.setQueryData(metaQueryKey('/player/faker'), meta)
    return renderToStaticMarkup(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={['/player/faker']}>
                <RouteMeta />
            </MemoryRouter>
        </QueryClientProvider>
    )
}

describe('RouteMeta', () => {
    test('renders the title, description, canonical and share tags from the route meta', () => {
        const html = head(META)

        expect(html).toContain('<title>Faker</title>')
        expect(html).toContain(
            '<meta content="Pro player" name="description"/>'
        )
        expect(html).toContain(
            '<link href="https://prosbase.com/player/faker" rel="canonical"/>'
        )
        expect(html).toContain(
            '<meta content="https://prosbase.com/og/default.png" property="og:image"/>'
        )
    })

    test('marks noindex pages', () => {
        expect(head({ ...META, noindex: true })).toContain(
            '<meta content="noindex, follow" name="robots"/>'
        )
        expect(head(META)).toContain(
            '<meta content="index, follow, max-image-preview:large" name="robots"/>'
        )
    })

    test('escapes JSON-LD so it cannot close its script tag', () => {
        const html = head({
            ...META,
            jsonLd: [{ '@type': 'Person', 'name': '</script><b>' }],
        })

        expect(html).toContain('"name":"\\u003c/script>\\u003cb>"')
        expect(html).not.toContain('</script><b>')
    })
})
