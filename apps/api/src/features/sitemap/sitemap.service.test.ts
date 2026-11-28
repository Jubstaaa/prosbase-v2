import { describe, expect, test } from 'bun:test'

import { renderSitemaps, type SitemapData } from './sitemap.service.ts'

const SITE = 'https://prosbase.com'
const NOW = new Date('2026-11-26T10:00:00.000Z')

const empty: SitemapData = {
    championIds: [],
    leagues: [],
    patches: [],
    players: [],
    teams: [],
}

describe('renderSitemaps', () => {
    test('the index lists every file it renders, under the site URL', () => {
        const files = renderSitemaps(
            SITE,
            {
                ...empty,
                championIds: ['Ahri'],
                teams: [{ lastmod: null, slug: 'fnatic' }],
            },
            NOW
        )

        const index = files.get('sitemap.xml')!
        const listed = [...index.matchAll(/<loc>(.*?)<\/loc>/g)].map(
            match => match[1]
        )
        const rendered = [...files.keys()]
            .filter(name => name !== 'sitemap.xml')
            .map(name => `${SITE}/${name}`)
        expect(listed).toEqual(rendered)
        expect(rendered).toContain(`${SITE}/sitemaps/champions.xml`)
        expect(rendered).toContain(`${SITE}/sitemaps/teams-0.xml`)
    })

    test('a player gets the sub pages it has data for', () => {
        const files = renderSitemaps(
            SITE,
            {
                ...empty,
                players: [
                    {
                        hasPentakills: false,
                        hasStats: false,
                        hasSummoners: false,
                        lastmod: null,
                        slug: 'bare',
                    },
                    {
                        hasPentakills: true,
                        hasStats: true,
                        hasSummoners: true,
                        lastmod: null,
                        slug: 'full',
                    },

                    {
                        hasPentakills: true,
                        hasStats: false,
                        hasSummoners: false,
                        lastmod: null,
                        slug: 'videos-only',
                    },
                ],
            },
            NOW
        )

        const locs = [
            ...files
                .get('sitemaps/players-0.xml')!
                .matchAll(/<loc>(.*?)<\/loc>/g),
        ].map(match => match[1])
        expect(locs).toEqual([
            `${SITE}/player/bare`,
            `${SITE}/player/full`,
            `${SITE}/player/full/stats`,
            `${SITE}/player/full/probuilds`,
            `${SITE}/player/full/records`,
            `${SITE}/player/full/pentakills`,
            `${SITE}/player/videos-only`,
        ])
    })

    test('lastmod is the row date, or now when the row has none', () => {
        const files = renderSitemaps(
            SITE,
            {
                ...empty,
                leagues: [
                    {
                        lastmod: new Date('2026-01-02T03:04:05.000Z'),
                        slug: 'lec',
                    },
                    { lastmod: null, slug: 'lck' },
                ],
            },
            NOW
        )

        const lastmods = [
            ...files
                .get('sitemaps/leagues-0.xml')!
                .matchAll(/<lastmod>(.*?)<\/lastmod>/g),
        ].map(match => match[1])
        expect(lastmods).toEqual([
            '2026-01-02T03:04:05.000Z',
            NOW.toISOString(),
        ])
    })

    test('slugs are escaped for XML', () => {
        const files = renderSitemaps(
            SITE,
            { ...empty, teams: [{ lastmod: null, slug: 'a&b' }] },
            NOW
        )

        expect(files.get('sitemaps/teams-0.xml')).toContain(
            `<loc>${SITE}/teams/a&amp;b</loc>`
        )
    })

    test('a list longer than one file is split into numbered files', () => {
        const teams = Array.from({ length: 10_001 }, (_, i) => ({
            lastmod: null,
            slug: `team-${i}`,
        }))
        const files = renderSitemaps(SITE, { ...empty, teams }, NOW)

        expect(files.has('sitemaps/teams-0.xml')).toBe(true)
        expect(files.has('sitemaps/teams-1.xml')).toBe(true)
        expect(files.get('sitemaps/teams-1.xml')).toContain(
            `${SITE}/teams/team-10000`
        )
    })

    test('empty lists render no file, and static routes are always there', () => {
        const files = renderSitemaps(SITE, empty, NOW)

        expect([...files.keys()]).toEqual([
            'sitemap.xml',
            'sitemaps/static.xml',
        ])
        expect(files.get('sitemaps/static.xml')).toContain(
            `<loc>${SITE}/leaderboards</loc>`
        )
    })
})
