import { describe, expect, test } from 'bun:test'

import { championMeta } from './champion.ts'
import { canonicalUrl, ogImageUrl } from './common.ts'
import { leagueMeta } from './league.ts'
import { playerMeta, playerTabMeta } from './player.ts'
import { staticMeta } from './static-routes.ts'
import { notFoundMeta, redirectMeta, unavailableMeta } from './status-pages.ts'
import { teamMeta } from './team.ts'

const SITE = 'https://prosbase.com'

describe('helpers', () => {
    test('ogImageUrl builds absolute url', () => {
        expect(ogImageUrl(SITE, 'player')).toBe(
            'https://prosbase.com/og/player.png'
        )
    })

    test('canonicalUrl joins site and path', () => {
        expect(canonicalUrl(SITE, '/probuilds')).toBe(
            'https://prosbase.com/probuilds'
        )
    })

    test('canonicalUrl normalizes trailing site slash', () => {
        expect(canonicalUrl('https://prosbase.com/', '/pros')).toBe(
            'https://prosbase.com/pros'
        )
    })
})

describe('staticMeta', () => {
    test('home route', () => {
        const meta = staticMeta(SITE, '/')
        expect(meta).not.toBeNull()
        expect(meta!.title).toContain('Prosbase')
        expect(meta!.canonical).toBe('https://prosbase.com/')
        expect(meta!.ogImage).toBe('https://prosbase.com/og/default.png')
        expect(meta!.noindex).toBeUndefined()
    })

    test('probuilds uses its own og image', () => {
        const meta = staticMeta(SITE, '/probuilds')
        expect(meta!.ogImage).toBe('https://prosbase.com/og/probuilds.png')
    })

    test('unknown static path returns null', () => {
        expect(staticMeta(SITE, '/player/remix')).toBeNull()
    })

    test('pentakills static route', () => {
        const meta = staticMeta(SITE, '/pentakills')
        expect(meta).not.toBeNull()
        expect(meta!.title).toContain('Pentakills')
        expect(meta!.canonical).toBe('https://prosbase.com/pentakills')
        expect(meta!.noindex).toBeUndefined()
    })
})

describe('status templates', () => {
    test('notFoundMeta is a noindex 404 with crawlable copy', () => {
        const meta = notFoundMeta(SITE, '/nope')
        expect(meta.noindex).toBe(true)
        expect(meta.status).toBe(404)
        expect(meta.h1).toBe('Page Not Found')
        expect(meta.ogImage).toBe('https://prosbase.com/og/default.png')
    })

    test('unavailableMeta is a noindex 503', () => {
        const meta = unavailableMeta(SITE, '/pros')
        expect(meta.noindex).toBe(true)
        expect(meta.status).toBe(503)
    })

    test('redirectMeta carries the 301 target and canonicalizes to it', () => {
        const meta = redirectMeta(SITE, '/player/remix')
        expect(meta.status).toBe(301)
        expect(meta.redirect).toBe('/player/remix')
        expect(meta.canonical).toBe('https://prosbase.com/player/remix')
    })
})

describe('entity templates', () => {
    test('playerMeta uses roster name and team', () => {
        const meta = playerMeta(SITE, '/player/remix', {
            realName: 'Someone',
            role: 'MID',
            rosterName: 'Remix',
            teamName: 'Fnatic',
        })
        expect(meta.title).toBe('Remix — Pro Builds & Stats | Prosbase')
        expect(meta.description).toContain('Fnatic')
        expect(meta.canonical).toBe('https://prosbase.com/player/remix')
        expect(meta.ogImage).toBe('https://prosbase.com/og/player.png')
        expect(meta.ogType).toBe('profile')
    })

    test('playerMeta without team omits team phrase', () => {
        const meta = playerMeta(SITE, '/player/x', {
            realName: null,
            role: null,
            rosterName: 'X',
            teamName: null,
        })
        expect(meta.title).toBe('X — Pro Builds & Stats | Prosbase')
        expect(meta.description).not.toContain('undefined')
    })

    test('teamMeta', () => {
        const meta = teamMeta(SITE, '/teams/t1', {
            name: 'T1',
            shortName: 'T1',
        })
        expect(meta.title).toBe('T1 — Roster & Pro Builds | Prosbase')
        expect(meta.ogImage).toBe('https://prosbase.com/og/team.png')
        expect(meta.intro).not.toContain('undefined')
    })

    test('teamMeta lists the roster in the crawlable intro', () => {
        const meta = teamMeta(SITE, '/teams/t1', {
            name: 'T1',
            regionCode: 'KR',
            roster: ['Faker', 'Keria'],
            shortName: 'T1',
        })
        expect(meta.intro).toContain('Faker, Keria')
        expect(meta.intro).toContain('(KR)')
    })

    test('leagueMeta', () => {
        const meta = leagueMeta(SITE, '/leagues/lck', { name: 'LCK' })
        expect(meta.title).toBe('LCK — Teams & Players | Prosbase')
        expect(meta.ogImage).toBe('https://prosbase.com/og/league.png')
        expect(meta.intro).not.toContain('undefined')
    })

    test('championMeta', () => {
        const meta = championMeta(SITE, '/champions/Ahri', {
            name: 'Ahri',
            title: 'the Nine-Tailed Fox',
        })
        expect(meta.title).toBe(
            'Ahri Pro Builds — Items, Runes & Skill Order | Prosbase'
        )
        expect(meta.ogImage).toBe('https://prosbase.com/og/champion.png')
    })
})

describe('playerTabMeta', () => {
    const P = { hasPentakills: true, hasSummoners: true, name: 'Remix' }

    test('probuilds indexable with summoners', () => {
        const m = playerTabMeta(SITE, '/player/remix/probuilds', 'probuilds', P)
        expect(m.title).toBe(
            'Remix Probuilds — Items, Runes & Skill Order | Prosbase'
        )
        expect(m.canonical).toBe('https://prosbase.com/player/remix/probuilds')
        expect(m.ogImage).toBe('https://prosbase.com/og/player.png')
        expect(m.noindex).toBeUndefined()
    })

    test('probuilds noindex without summoners', () => {
        const m = playerTabMeta(SITE, '/player/x/probuilds', 'probuilds', {
            hasPentakills: false,
            hasSummoners: false,
            name: 'X',
        })
        expect(m.noindex).toBe(true)
    })

    test('records indexable with summoners', () => {
        const m = playerTabMeta(SITE, '/player/remix/records', 'records', P)
        expect(m.title).toBe('Remix Records & Peak Rank | Prosbase')
        expect(m.noindex).toBeUndefined()
    })

    test('pentakills indexable with pentakills', () => {
        const m = playerTabMeta(
            SITE,
            '/player/remix/pentakills',
            'pentakills',
            P
        )
        expect(m.title).toBe('Remix Pentakills | Prosbase')
        expect(m.noindex).toBeUndefined()
    })

    test('pentakills noindex when none', () => {
        const m = playerTabMeta(
            SITE,
            '/player/remix/pentakills',
            'pentakills',
            { hasPentakills: false, hasSummoners: true, name: 'Remix' }
        )
        expect(m.noindex).toBe(true)
    })

    test('live always noindex', () => {
        const m = playerTabMeta(SITE, '/player/remix/live', 'live', P)
        expect(m.title).toBe('Remix Live Game | Prosbase')
        expect(m.noindex).toBe(true)
    })
})
