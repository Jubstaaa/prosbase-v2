import { describe, expect, test } from 'bun:test'
import { buildPlayerHandleCounts, buildSocialLink, buildTeamIdLookup, resolvePlayerPhoto } from './esports-sync.ts'

describe('buildSocialLink', () => {
    // Regression: Cargo sends fully numeric handles as JSON numbers, which crashed
    // the player sync with "val.startsWith is not a function" and dropped those
    // players entirely.
    test('accepts numeric handles from Cargo', () => {
        expect(buildSocialLink(5287052, 'https://x.com/')).toBe('https://x.com/5287052')
        expect(buildSocialLink(1813424, 'https://reddit.com/user/')).toBe('https://reddit.com/user/1813424')
    })

    test('prefixes a plain handle', () => {
        expect(buildSocialLink('INTERNETHULK', 'https://x.com/')).toBe('https://x.com/INTERNETHULK')
    })

    test('leaves an absolute url alone', () => {
        expect(buildSocialLink('https://twitch.tv/foo', 'https://x.com/')).toBe('https://twitch.tv/foo')
    })

    test('returns the value unchanged when there is no prefix', () => {
        expect(buildSocialLink('some-handle')).toBe('some-handle')
    })

    test('treats empty, whitespace, null and undefined as absent', () => {
        expect(buildSocialLink('')).toBeNull()
        expect(buildSocialLink('   ')).toBeNull()
        expect(buildSocialLink(null)).toBeNull()
        expect(buildSocialLink(undefined)).toBeNull()
    })

    test('trims surrounding whitespace before prefixing', () => {
        expect(buildSocialLink('  handle  ', 'https://x.com/')).toBe('https://x.com/handle')
    })
})

describe('buildTeamIdLookup', () => {
    // Regression: player and team-league sync keyed teams by display name, but Cargo
    // references teams by wiki page name, so every disambiguated team ("LYON (2024
    // American Team)") lost its whole roster and league links.
    test('resolves a disambiguated wiki page name', () => {
        const lookup = buildTeamIdLookup(
            [{ id: 928951, name: 'LYON' }],
            [{ _pageID: 928951, OverviewPage: 'LYON (2024 American Team)' }],
        )
        expect(lookup.get('LYON (2024 American Team)')).toBe(928951)
    })

    test('page name wins over another team sharing the display name', () => {
        const lookup = buildTeamIdLookup(
            [{ id: 1, name: 'Forsaken' }, { id: 2, name: 'Forsaken' }],
            [{ _pageID: 1, OverviewPage: 'Forsaken' }, { _pageID: 2, OverviewPage: 'Forsaken (Polish Team)' }],
        )
        expect(lookup.get('Forsaken')).toBe(1)
        expect(lookup.get('Forsaken (Polish Team)')).toBe(2)
    })

    test('falls back to display names when Cargo returned nothing', () => {
        const lookup = buildTeamIdLookup([{ id: 294322, name: 'T1' }], [])
        expect(lookup.get('T1')).toBe(294322)
    })

    test('normalizes underscores, entities and numeric names', () => {
        const lookup = buildTeamIdLookup(
            [{ id: 7, name: '300' }],
            [{ _pageID: 5, OverviewPage: 'Rich_Gang_(Norwegian_Team)' }, { _pageID: 6, OverviewPage: 'Fnatic &amp; Co' }],
        )
        expect(lookup.get('Rich Gang (Norwegian Team)')).toBe(5)
        expect(lookup.get('Fnatic & Co')).toBe(6)
        expect(lookup.get('300')).toBe(7)
    })

    test('skips rows without a page id or page name', () => {
        const lookup = buildTeamIdLookup([], [{ _pageID: null, OverviewPage: 'Ghost' }, { _pageID: 9, OverviewPage: '' }])
        expect(lookup.size).toBe(0)
    })
})

describe('resolvePlayerPhoto', () => {
    // Regression: namesakes without an image of their own (ray-3, vibe-1, peyz-1)
    // fell through to the bare handle and took the famous player's photo.
    const photoMap = new Map([
        ['Ray', 'ray.png'],
        ['ray', 'ray.png'],
        ['Ray (Hsieh Chia-Jui)', 'ray-hsieh.png'],
        ['Faker', 'faker.png'],
        ['faker', 'faker.png'],
    ])
    const rows = [
        { _pageID: 1, _pageName: 'Ray', OverviewPage: 'Ray', Player: 'Ray', ID: 'Ray' },
        { _pageID: 2, _pageName: 'Ray (Ken Le)', OverviewPage: 'Ray (Ken Le)', Player: 'Ray', ID: 'Ray' },
        { _pageID: 3, _pageName: 'Ray (Hsieh Chia-Jui)', OverviewPage: 'Ray (Hsieh Chia-Jui)', Player: 'Ray', ID: 'Ray' },
        { _pageID: 4, _pageName: 'Faker (Lee Sang-hyeok)', OverviewPage: 'Faker (Lee Sang-hyeok)', Player: 'Faker', ID: 'Faker' },
        { _pageID: 5, _pageName: 'Ray (Nuno Santos)', OverviewPage: 'Ray (Nuno Santos)', Player: 'Ray', ID: 'Ray', Image: 'Ray Nuno 2024.png' },
    ]
    const handleCounts = buildPlayerHandleCounts(rows)

    test('uses the player\'s own page image', () => {
        expect(resolvePlayerPhoto(rows[0], photoMap, handleCounts)).toBe('ray.png')
        expect(resolvePlayerPhoto(rows[2], photoMap, handleCounts)).toBe('ray-hsieh.png')
    })

    test('does not borrow a namesake\'s photo through the shared handle', () => {
        expect(resolvePlayerPhoto(rows[1], photoMap, handleCounts)).toBeNull()
    })

    test('falls back to the bare handle when no one else shares it', () => {
        expect(resolvePlayerPhoto(rows[3], photoMap, handleCounts)).toBe('faker.png')
    })

    test('falls back to the player\'s own infobox image', () => {
        expect(resolvePlayerPhoto(rows[4], photoMap, handleCounts)).toContain('Ray_Nuno_2024.png')
    })
})
