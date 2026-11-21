import { describe, expect, test } from 'bun:test'
import {
    manualPlayerSchema,
    pentakillVideoSchema,
    profileRequestStatusSchema,
    regionWindowSchema,
    seasonSchema,
    splitCreateSchema,
    splitUpdateSchema,
    summonerAssignSchema,
    summonerCreateSchema,
    womenLeagueSchema,
} from './admin-schemas.ts'

describe('season and split schemas', () => {
    test('order 0 is a valid position', () => {
        expect(seasonSchema.parse({ name: 'S15', order: 0 })).toEqual({ name: 'S15', order: 0 })
        expect(splitUpdateSchema.parse({ order: 0 })).toEqual({ order: 0 })
        expect(splitCreateSchema.parse({ seasonId: 3, name: null, order: 0 })).toEqual({ seasonId: 3, name: null, order: 0 })
    })

    test('order must be an integer', () => {
        expect(seasonSchema.safeParse({ name: 'S15' }).success).toBe(false)
        expect(seasonSchema.safeParse({ name: 'S15', order: '1' }).success).toBe(false)
        expect(splitUpdateSchema.safeParse({ order: 1.5 }).success).toBe(false)
    })

    test('a blank season name is rejected and a padded one trimmed', () => {
        expect(seasonSchema.safeParse({ name: '   ', order: 1 }).success).toBe(false)
        expect(seasonSchema.parse({ name: ' S15 ', order: 1 }).name).toBe('S15')
    })

    test('a split needs its season', () => {
        expect(splitCreateSchema.safeParse({ order: 1 }).success).toBe(false)
    })
})

describe('summoner schemas', () => {
    const summoner = { puuid: 'p'.repeat(78), gameName: 'Hide on bush', tagLine: 'KR1', region: 'KR' as const }

    test('an unranked account is accepted', () => {
        expect(summonerCreateSchema.safeParse({ ...summoner, rank: null, leaguePoints: 0, wins: 0, losses: 0 }).success).toBe(true)
        expect(summonerCreateSchema.safeParse(summoner).success).toBe(true)
    })

    test('unknown keys never reach the insert', () => {
        expect(summonerCreateSchema.parse({ ...summoner, playerId: 7, createdAt: 'x' })).toEqual(summoner)
    })

    test('rejects a missing puuid, wrong types and oversized values', () => {
        expect(summonerCreateSchema.safeParse({ ...summoner, puuid: undefined }).success).toBe(false)
        expect(summonerCreateSchema.safeParse({ ...summoner, leaguePoints: '12' }).success).toBe(false)
        expect(summonerCreateSchema.safeParse({ ...summoner, tagLine: 'x'.repeat(21) }).success).toBe(false)
    })

    // Regression: any string up to 10 characters was stored, so a typo made an account no
    // region filter or Riot lookup could find.
    test('only accepts a real region, stored as its code', () => {
        expect(summonerCreateSchema.safeParse({ ...summoner, region: 'XX' }).success).toBe(false)
        expect(summonerCreateSchema.safeParse({ ...summoner, region: '' }).success).toBe(false)
        expect(summonerCreateSchema.parse({ ...summoner, region: 'euw1' }).region).toBe('EUW')
        expect(summonerCreateSchema.parse({ ...summoner, region: 'eune' }).region).toBe('EUNE')
    })

    test('rejects bodies that are not objects', () => {
        expect(summonerCreateSchema.safeParse(null).success).toBe(false)
        expect(summonerCreateSchema.safeParse('puuid').success).toBe(false)
        expect(summonerCreateSchema.safeParse([]).success).toBe(false)
    })

    test('assignment takes a player id or null, but not nothing', () => {
        expect(summonerAssignSchema.parse({ playerId: null })).toEqual({ playerId: null })
        expect(summonerAssignSchema.parse({ playerId: -12 })).toEqual({ playerId: -12 })
        expect(summonerAssignSchema.safeParse({}).success).toBe(false)
    })
})

describe('manual player schema', () => {
    test('trims the roster name and keeps optional fields optional', () => {
        expect(manualPlayerSchema.parse({ rosterName: '  Remix ' })).toEqual({ rosterName: 'Remix' })
    })

    test('accepts the dashboard payload', () => {
        const payload = {
            rosterName: 'Remix',
            realName: null,
            role: 'MID',
            birthdate: null,
            teamId: null,
            photo: null,
            nationalities: ['TR'],
            puuids: ['puuid-1'],
            socialLinks: [{ platform: 'TWITCH', link: 'https://twitch.tv/remix' }],
        }
        expect(manualPlayerSchema.parse(payload)).toEqual(payload)
    })

    test('rejects a blank roster name and malformed lists', () => {
        expect(manualPlayerSchema.safeParse({ rosterName: ' ' }).success).toBe(false)
        expect(manualPlayerSchema.safeParse({}).success).toBe(false)
        expect(manualPlayerSchema.safeParse({ rosterName: 'Remix', puuids: 'puuid-1' }).success).toBe(false)
        expect(manualPlayerSchema.safeParse({ rosterName: 'Remix', socialLinks: [{ platform: 'X' }] }).success).toBe(false)
    })

    test('rejects fields it does not know instead of dropping them', () => {
        expect(manualPlayerSchema.safeParse({ rosterName: 'Remix', summonerIds: ['puuid-1'] }).success).toBe(false)
        expect(
            manualPlayerSchema.safeParse({ rosterName: 'Remix', socialLinks: [{ platform: 'X', link: 'https://x.com/r', id: 1 }] }).success,
        ).toBe(false)
    })

    // Each list becomes one IN (...) or one multi-row insert inside the manual-player lock.
    test('caps the size of every list and of its entries', () => {
        const accepts = (body: object) => manualPlayerSchema.safeParse({ rosterName: 'Remix', ...body }).success
        const link = { platform: 'X', link: 'https://x.com/remix' }

        expect(accepts({ puuids: Array.from({ length: 50 }, (_, i) => `p${i}`) })).toBe(true)
        expect(accepts({ puuids: Array.from({ length: 51 }, (_, i) => `p${i}`) })).toBe(false)
        expect(accepts({ puuids: ['p'.repeat(101)] })).toBe(false)
        expect(accepts({ puuids: [''] })).toBe(false)
        expect(accepts({ nationalities: Array.from({ length: 11 }, () => 'TR') })).toBe(false)
        expect(accepts({ nationalities: ['T'.repeat(11)] })).toBe(false)
        expect(accepts({ socialLinks: Array.from({ length: 21 }, () => link) })).toBe(false)
        expect(accepts({ socialLinks: [{ ...link, platform: 'P'.repeat(51) }] })).toBe(false)
        expect(accepts({ socialLinks: [{ ...link, link: `https://x.com/${'a'.repeat(500)}` }] })).toBe(false)
    })

    // The player page renders a stored link as an href.
    test('takes only http and https social links', () => {
        const accepts = (link: string) =>
            manualPlayerSchema.safeParse({ rosterName: 'Remix', socialLinks: [{ platform: 'TWITCH', link }] }).success

        expect(accepts('https://twitch.tv/remix')).toBe(true)
        expect(accepts('http://twitter.com/remix')).toBe(true)
        expect(accepts('javascript:alert(1)//twitch.tv/')).toBe(false)
        expect(accepts('data:text/html,<script>alert(1)</script>')).toBe(false)
        expect(accepts('ftp://example.com/remix')).toBe(false)
        expect(accepts('https://user:secret@twitch.tv/remix')).toBe(false)
        expect(accepts('user@twitch.tv/remix')).toBe(false)
    })

    // A link the URL parser rejects must come back as a validation error, not throw out of
    // safeParse (which the route turns into a 500).
    test('a malformed link is refused, not thrown', () => {
        for (const link of ['twitch tv/remix', 'https://', 'https://exa mple.com', 'http://[::1']) {
            const result = manualPlayerSchema.safeParse({ rosterName: 'Remix', socialLinks: [{ platform: 'TWITCH', link }] })
            expect([link, result.success]).toEqual([link, false])
        }
    })

    // The old dashboard stored links without a scheme, and the editor sends stored links back on
    // every save, so those have to keep saving.
    test('stores a link without a scheme as https, trimmed', () => {
        const linkOf = (link: string) =>
            manualPlayerSchema.parse({ rosterName: 'Remix', socialLinks: [{ platform: 'TWITCH', link }] }).socialLinks?.[0]?.link

        expect(linkOf('twitch.tv/remix')).toBe('https://twitch.tv/remix')
        expect(linkOf('  www.twitter.com/remix ')).toBe('https://www.twitter.com/remix')
        expect(linkOf(' http://twitter.com/remix ')).toBe('http://twitter.com/remix')
    })
})

describe('other admin schemas', () => {
    test('women league flag must be a boolean', () => {
        expect(womenLeagueSchema.safeParse({ womenLeague: 'true' }).success).toBe(false)
        expect(womenLeagueSchema.parse({ womenLeague: false })).toEqual({ womenLeague: false })
    })

    test('a pentakill video may belong to a manual player', () => {
        expect(pentakillVideoSchema.parse({ playerId: -3, championId: 103, url: ' https://x.test/v ' })).toEqual({
            playerId: -3,
            championId: 103,
            url: 'https://x.test/v',
        })
        expect(pentakillVideoSchema.safeParse({ playerId: 1, championId: 103, url: '' }).success).toBe(false)
    })

    // The video URL is rendered as a link on the pentakill pages, like a social link.
    test('a pentakill video URL must be a web link', () => {
        expect(pentakillVideoSchema.safeParse({ playerId: 1, championId: 103, url: 'javascript:alert(1)' }).success).toBe(false)
    })

    test('a region window end must parse as a date when present', () => {
        expect(regionWindowSchema.safeParse({ splitId: 1, regionCode: 'euw', endAt: '2026-01-08T00:00:00Z' }).success).toBe(true)
        expect(regionWindowSchema.safeParse({ splitId: 1, regionCode: 'euw', endAt: null }).success).toBe(true)
        expect(regionWindowSchema.safeParse({ splitId: 1, regionCode: 'euw', endAt: 'soon' }).success).toBe(false)
    })

    test('profile request status is limited to the known values', () => {
        expect(profileRequestStatusSchema.safeParse({ status: 'done' }).success).toBe(true)
        expect(profileRequestStatusSchema.safeParse({ status: 'archived' }).success).toBe(false)
    })
})
