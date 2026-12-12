import { describe, expect, test, vi } from 'vitest'

import { createLogger } from '@/logger.ts'

import { type MetaLoaders, resolveMeta } from './meta.service.ts'

const SITE = 'https://prosbase.com'
const REMIX_PHOTO =
    'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/1/1a/FNC_Remix.png'

const loaders: MetaLoaders = {
    champion: slug =>
        Promise.resolve(
            slug.toLowerCase() === 'ahri'
                ? { id: 'Ahri', name: 'Ahri', title: 'the Nine-Tailed Fox' }
                : null
        ),
    esportsMatch: matchId =>
        Promise.resolve(
            matchId === '113475871523985211'
                ? {
                      blockName: 'Quarterfinals',
                      league: 'Worlds',
                      startTime: '2025-10-31T07:00:00Z',
                      teams: ['T1', "Anyone's Legend"],
                  }
                : null
        ),
    league: slug =>
        Promise.resolve(slug === 'lck' ? { name: 'LCK', teams: ['T1'] } : null),
    patchExists: patch =>
        Promise.resolve(patch === '16.15' || patch === '16.14'),
    player: slug =>
        Promise.resolve(
            slug.toLowerCase() === 'remix'
                ? {
                      hasSummoners: true,
                      photo: REMIX_PHOTO,
                      realName: 'R',
                      role: 'MID',
                      rosterName: 'Remix',
                      slug: 'remix',
                      teamName: 'Fnatic',
                  }
                : slug === 'lóvely'
                  ? {
                        hasSummoners: true,
                        photo: null,
                        realName: null,
                        role: 'support',
                        rosterName: 'Lóvely',
                        slug: 'lóvely',
                        teamName: null,
                    }
                  : slug === 'nopenta'
                    ? {
                          hasSummoners: true,
                          photo: null,
                          realName: null,
                          role: null,
                          rosterName: 'NoPenta',
                          slug: 'nopenta',
                          teamName: null,
                      }
                    : slug === 'pentaonly'
                      ? {
                            hasSummoners: false,
                            photo: null,
                            realName: null,
                            role: null,
                            rosterName: 'PentaOnly',
                            slug: 'pentaonly',
                            teamName: null,
                        }
                      : null
        ),
    playerHasPentakills: slug =>
        Promise.resolve(slug === 'remix' || slug === 'pentaonly'),
    team: slug =>
        Promise.resolve(
            slug === 't1'
                ? {
                      name: 'T1',
                      regionCode: 'KR',
                      roster: ['Faker'],
                      shortName: 'T1',
                  }
                : null
        ),
}

describe('resolveMeta', () => {
    test('a failing loader falls back to the unavailable meta and says why', async () => {
        const logged = vi.spyOn(createLogger('meta'), 'error')
        const outage = new Error('connection refused')

        const meta = await resolveMeta(SITE, '/teams/t1', {
            ...loaders,
            team: () => Promise.reject(outage),
        })

        expect(meta.status).toBe(503)
        expect(logged).toHaveBeenCalledWith(
            { err: outage, path: '/teams/t1' },
            expect.stringContaining('/teams/t1')
        )
        logged.mockRestore()
    })

    test('static route', async () => {
        const meta = await resolveMeta(SITE, '/probuilds', loaders)
        expect(meta.title).toContain('Pro Builds')
        expect(meta.noindex).toBeUndefined()
        expect(meta.status).toBeUndefined()
    })

    test('leaderboards is its own indexable route', async () => {
        const meta = await resolveMeta(SITE, '/leaderboards', loaders)
        expect(meta.status).toBeUndefined()
        expect(meta.noindex).toBeUndefined()
        expect(meta.title).toContain('Leaderboards')
        expect(meta.canonical).toBe('https://prosbase.com/leaderboards')
        expect(meta.h1).toBeTruthy()
    })

    test('static route ships server-rendered content', async () => {
        const meta = await resolveMeta(SITE, '/', loaders)
        expect(meta.h1).toBeTruthy()
        expect(meta.intro).toBeTruthy()
        expect(meta.jsonLd?.some(node => node['@type'] === 'WebSite')).toBe(
            true
        )
    })

    test('player detail', async () => {
        const meta = await resolveMeta(SITE, '/player/remix', loaders)
        expect(meta.title).toBe('Remix — Pro Builds & Stats | Prosbase')
        expect(meta.h1).toBe('Remix — Pro Builds and Stats')
        expect(meta.intro).toContain('Fnatic')
        expect(meta.jsonLd?.[0]?.['@type']).toBe('Person')
    })

    test('player pages carry the photo so the hero image can be preloaded', async () => {
        expect(
            (await resolveMeta(SITE, '/player/remix', loaders)).playerPhoto
        ).toBe(REMIX_PHOTO)
        expect(
            (await resolveMeta(SITE, '/player/remix/stats', loaders))
                .playerPhoto
        ).toBe(REMIX_PHOTO)
        expect(
            (await resolveMeta(SITE, '/player/nopenta', loaders)).playerPhoto
        ).toBeUndefined()
    })

    test('a percent-encoded player path resolves to the decoded slug', async () => {
        const meta = await resolveMeta(SITE, '/player/l%C3%B3vely', loaders)
        expect(meta.status).toBeUndefined()
        expect(meta.h1).toBe('Lóvely — Pro Builds and Stats')
        expect(meta.canonical).toBe('https://prosbase.com/player/l%C3%B3vely')
    })

    test('malformed percent-encoding -> 404', async () => {
        const meta = await resolveMeta(SITE, '/player/%E0%A4%A', loaders)
        expect(meta.status).toBe(404)
    })

    test('unresolved player slug -> 404 noindex', async () => {
        const meta = await resolveMeta(SITE, '/player/ghost', loaders)
        expect(meta.noindex).toBe(true)
        expect(meta.status).toBe(404)
        expect(meta.canonical).toBe('https://prosbase.com/player/ghost')
    })

    test('team detail', async () => {
        const meta = await resolveMeta(SITE, '/teams/t1', loaders)
        expect(meta.title).toBe('T1 — Roster & Pro Builds | Prosbase')
        expect(meta.intro).toContain('Faker')
        expect(meta.jsonLd?.[0]?.['@type']).toBe('SportsTeam')
    })

    test('unresolved team -> 404', async () => {
        const meta = await resolveMeta(SITE, '/teams/nope', loaders)
        expect(meta.status).toBe(404)
        expect(meta.noindex).toBe(true)
    })

    test('league detail', async () => {
        const meta = await resolveMeta(SITE, '/leagues/lck', loaders)
        expect(meta.title).toBe('LCK — Teams & Players | Prosbase')
        expect(meta.intro).toContain('T1')
    })

    test('champion detail', async () => {
        const meta = await resolveMeta(SITE, '/champions/Ahri', loaders)
        expect(meta.title).toContain('Ahri Pro Builds')
        expect(meta.h1).toContain('Ahri Pro Builds')
        expect(meta.canonical).toBe(`${SITE}/champions/Ahri`)
        expect(meta.championId).toBe('Ahri')
    })

    test('unknown champion -> 404, not a redirect', async () => {
        const meta = await resolveMeta(SITE, '/champions/notachampion', loaders)
        expect(meta.status).toBe(404)
        expect(meta.redirect).toBeUndefined()
    })

    test('champion in another casing -> 301 to the Data Dragon id', async () => {
        const meta = await resolveMeta(SITE, '/champions/ahri', loaders)
        expect(meta.status).toBe(301)
        expect(meta.redirect).toBe('/champions/Ahri')
    })

    test('extra segment on team route -> 404', async () => {
        const meta = await resolveMeta(SITE, '/teams/t1/roster', loaders)
        expect(meta.status).toBe(404)
    })

    test('dashboard -> noindex 200', async () => {
        const meta = await resolveMeta(SITE, '/dashboard/players', loaders)
        expect(meta.noindex).toBe(true)
        expect(meta.status).toBeUndefined()
    })

    test('stream overlay -> noindex 200', async () => {
        const meta = await resolveMeta(SITE, '/stream-overlay', loaders)
        expect(meta.noindex).toBe(true)
        expect(meta.status).toBeUndefined()
    })

    test('unknown path -> 404 noindex', async () => {
        const meta = await resolveMeta(SITE, '/totally/unknown', loaders)
        expect(meta.noindex).toBe(true)
        expect(meta.status).toBe(404)
    })

    test('player slug in another casing -> 301 to the stored slug', async () => {
        const meta = await resolveMeta(SITE, '/player/ReMix', loaders)
        expect(meta.status).toBe(301)
        expect(meta.redirect).toBe('/player/remix')
    })

    test('player tab in another casing keeps the tab on redirect', async () => {
        const meta = await resolveMeta(SITE, '/player/REMIX/probuilds', loaders)
        expect(meta.status).toBe(301)
        expect(meta.redirect).toBe('/player/remix/probuilds')
    })

    test('legacy bare player slug in another casing -> 301 to the stored slug', async () => {
        const meta = await resolveMeta(SITE, '/ReMix', loaders)
        expect(meta.redirect).toBe('/player/remix')
    })

    test('legacy bare player slug -> 301 to /player', async () => {
        const meta = await resolveMeta(SITE, '/remix', loaders)
        expect(meta.status).toBe(301)
        expect(meta.redirect).toBe('/player/remix')
    })

    test('unknown bare slug -> 404, not a redirect', async () => {
        const meta = await resolveMeta(SITE, '/not-a-player', loaders)
        expect(meta.status).toBe(404)
        expect(meta.redirect).toBeUndefined()
    })

    test('player probuilds tab', async () => {
        const meta = await resolveMeta(SITE, '/player/remix/probuilds', loaders)
        expect(meta.title).toBe(
            'Remix Probuilds — Items, Runes & Skill Order | Prosbase'
        )
        expect(meta.noindex).toBeUndefined()
    })

    test('player tab breadcrumb points at the player page', async () => {
        const meta = await resolveMeta(SITE, '/player/remix/stats', loaders)
        const crumb = meta.jsonLd?.find(
            node => node['@type'] === 'BreadcrumbList'
        )
        expect(JSON.stringify(crumb)).toContain(
            'https://prosbase.com/player/remix'
        )
    })

    test('player pentakills tab indexable when player has pentakills', async () => {
        const meta = await resolveMeta(
            SITE,
            '/player/remix/pentakills',
            loaders
        )
        expect(meta.noindex).toBeUndefined()
    })

    test('pentakills tab noindex when player has none', async () => {
        const meta = await resolveMeta(
            SITE,
            '/player/nopenta/pentakills',
            loaders
        )
        expect(meta.noindex).toBe(true)
    })

    test('pentakills tab noindex when player has pentakills but no summoners', async () => {
        const meta = await resolveMeta(
            SITE,
            '/player/pentaonly/pentakills',
            loaders
        )
        expect(meta.noindex).toBe(true)
    })

    test('player live tab always noindex', async () => {
        const meta = await resolveMeta(SITE, '/player/remix/live', loaders)
        expect(meta.title).toBe('Remix Live Game | Prosbase')
        expect(meta.noindex).toBe(true)
    })

    test('unknown player tab -> 404', async () => {
        const meta = await resolveMeta(SITE, '/player/remix/bogus', loaders)
        expect(meta.status).toBe(404)
        expect(meta.noindex).toBe(true)
    })

    test('tab on unresolved player -> 404', async () => {
        const meta = await resolveMeta(SITE, '/player/ghost/probuilds', loaders)
        expect(meta.status).toBe(404)
    })

    test('loader throwing -> 503, never a 404 and never rejects', async () => {
        const throwing: MetaLoaders = {
            ...loaders,
            player: () => Promise.reject(new Error('db down')),
        }
        const meta = await resolveMeta(SITE, '/player/remix', throwing)
        expect(meta.status).toBe(503)
        expect(meta.noindex).toBe(true)
    })

    test('role landing page', async () => {
        const meta = await resolveMeta(SITE, '/pros/mid', loaders)
        expect(meta.status).toBeUndefined()
        expect(meta.h1).toBe('Professional Mid Lane Players')
        expect(meta.canonical).toBe(`${SITE}/pros/mid`)
        expect(meta.noindex).toBeUndefined()
    })

    test('unknown role -> 404', async () => {
        const meta = await resolveMeta(SITE, '/pros/carry', loaders)
        expect(meta.status).toBe(404)
    })

    test('region leaderboard', async () => {
        const meta = await resolveMeta(SITE, '/leaderboards/euw', loaders)
        expect(meta.h1).toBe('Europe West Pro Player Leaderboard')
        expect(meta.title).toContain('EUW')
        expect(meta.canonical).toBe(`${SITE}/leaderboards/euw`)
    })

    test('unknown region -> 404', async () => {
        const meta = await resolveMeta(SITE, '/leaderboards/mars', loaders)
        expect(meta.status).toBe(404)
    })

    test('patch probuilds', async () => {
        const meta = await resolveMeta(SITE, '/probuilds/patch/16.15', loaders)
        expect(meta.h1).toBe('Patch 16.15 Pro Builds')
        expect(meta.canonical).toBe(`${SITE}/probuilds/patch/16.15`)
    })

    test('unknown patch -> 404', async () => {
        const meta = await resolveMeta(SITE, '/probuilds/patch/9.99', loaders)
        expect(meta.status).toBe(404)
    })

    test('esports hub is a static route', async () => {
        const meta = await resolveMeta(SITE, '/esports', loaders)
        expect(meta.status).toBeUndefined()
        expect(meta.title).toContain('Esports')
    })

    test('esports match carries the matchup and a SportsEvent', async () => {
        const meta = await resolveMeta(
            SITE,
            '/esports/match/113475871523985211',
            loaders
        )
        expect(meta.title).toBe(
            "T1 vs Anyone's Legend — Worlds Quarterfinals | Prosbase"
        )
        expect(meta.jsonLd?.[0]).toMatchObject({
            '@type': 'SportsEvent',
            'startDate': '2025-10-31T07:00:00Z',
        })
    })

    test('unknown or malformed esports match is a 404', async () => {
        expect(
            (await resolveMeta(SITE, '/esports/match/999999999', loaders))
                .status
        ).toBe(404)
        expect(
            (await resolveMeta(SITE, '/esports/match/abc', loaders)).status
        ).toBe(404)
    })
})

describe('resolveMeta route table', () => {
    const cases: [string, 301 | 404 | undefined, string | undefined][] = [
        ['/player/remix', undefined, undefined],
        ['/player/remix/stats', undefined, undefined],
        ['/player/remix/unknown-tab', 404, undefined],
        ['/player/remix/stats/extra', 404, undefined],
        ['/player/ReMix', 301, '/player/remix'],
        ['/probuilds/patch/16.15', undefined, undefined],
        ['/probuilds/patch/1.1', 404, undefined],
        ['/probuilds/patch', 404, undefined],
        ['/probuilds/other/16.15', 404, undefined],
        ['/esports/match/113475871523985211', undefined, undefined],
        ['/esports/match', 404, undefined],
        ['/esports/other/113475871523985211', 404, undefined],
        ['/esports/live', 404, undefined],
        ['/pros/mid', undefined, undefined],
        ['/pros/nobody', 404, undefined],
        ['/pros/mid/extra', 404, undefined],
        ['/leaderboards/euw', undefined, undefined],
        ['/leaderboards/mars', 404, undefined],
        ['/leaderboards/euw/extra', 404, undefined],
        ['/teams/t1', undefined, undefined],
        ['/teams/t1/extra', 404, undefined],
        ['/leagues/lck', undefined, undefined],
        ['/leagues/lck/extra', 404, undefined],
        ['/champions/Ahri', undefined, undefined],
        ['/champions/ahri', 301, '/champions/Ahri'],
        ['/champions/Ahri/extra', 404, undefined],
        ['/constructor/anything', 404, undefined],
        ['/unknown/anything', 404, undefined],
        ['/a/b/c/d', 404, undefined],
        ['/remix', 301, '/player/remix'],
    ]

    test.each(cases)('%s', async (path, status, redirect) => {
        const meta = await resolveMeta(SITE, path, loaders)

        expect(meta.status).toBe(status)
        expect(meta.redirect).toBe(redirect)
    })
})
