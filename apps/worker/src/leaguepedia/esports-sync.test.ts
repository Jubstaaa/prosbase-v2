import { describe, expect, spyOn, test } from 'bun:test'
import {
    insertChunked,
    assignPlayerSlugs,
    buildPlayerHandleCounts,
    buildPlayerPhotoMap,
    decodeHtmlEntities,
    wikiImageUrl,
    buildSocialLink,
    buildTeamIdLookup,
    resolvePlayerPhoto,
    selectWomenLeaguePlayerIds,
} from './esports-sync.ts'
import { createLogger } from '../runtime/logger.ts'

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
        const lookup = buildTeamIdLookup([{ id: 928951, name: 'LYON' }], [{ _pageID: 928951, OverviewPage: 'LYON (2024 American Team)' }])
        expect(lookup.get('LYON (2024 American Team)')).toBe(928951)
    })

    test('page name wins over another team sharing the display name', () => {
        const lookup = buildTeamIdLookup(
            [
                { id: 1, name: 'Forsaken' },
                { id: 2, name: 'Forsaken' },
            ],
            [
                { _pageID: 1, OverviewPage: 'Forsaken' },
                { _pageID: 2, OverviewPage: 'Forsaken (Polish Team)' },
            ],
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
            [
                { _pageID: 5, OverviewPage: 'Rich_Gang_(Norwegian_Team)' },
                { _pageID: 6, OverviewPage: 'Fnatic &amp; Co' },
            ],
        )
        expect(lookup.get('Rich Gang (Norwegian Team)')).toBe(5)
        expect(lookup.get('Fnatic & Co')).toBe(6)
        expect(lookup.get('300')).toBe(7)
    })

    test('skips rows without a page id or page name', () => {
        const lookup = buildTeamIdLookup(
            [],
            [
                { _pageID: null, OverviewPage: 'Ghost' },
                { _pageID: 9, OverviewPage: '' },
            ],
        )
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
        {
            _pageID: 5,
            _pageName: 'Ray (Nuno Santos)',
            OverviewPage: 'Ray (Nuno Santos)',
            Player: 'Ray',
            ID: 'Ray',
            Image: 'Ray Nuno 2024.png',
        },
    ]
    const handleCounts = buildPlayerHandleCounts(rows)

    test("uses the player's own page image", () => {
        expect(resolvePlayerPhoto(rows[0]!, photoMap, handleCounts)).toBe('ray.png')
        expect(resolvePlayerPhoto(rows[2]!, photoMap, handleCounts)).toBe('ray-hsieh.png')
    })

    test("does not borrow a namesake's photo through the shared handle", () => {
        expect(resolvePlayerPhoto(rows[1]!, photoMap, handleCounts)).toBeNull()
    })

    test('falls back to the bare handle when no one else shares it', () => {
        expect(resolvePlayerPhoto(rows[3]!, photoMap, handleCounts)).toBe('faker.png')
    })

    test("falls back to the player's own infobox image", () => {
        expect(resolvePlayerPhoto(rows[4]!, photoMap, handleCounts)).toContain('Ray_Nuno_2024.png')
    })
})

describe('buildPlayerPhotoMap', () => {
    const fileOf = (url: string | undefined) => decodeURIComponent(url?.split('/').pop() ?? '')

    // Regression: violet-1 showed "SE Violet 2021 Split 1" while Leaguepedia's infobox
    // shows Split 2, because both carry 2021 and the first one seen won the tie.
    test('prefers the latest SortDate over a same-year filename', () => {
        const map = buildPlayerPhotoMap([
            { Link: 'Violet (A)', FileName: 'SE Violet 2021 Split 1.png', SortDate: null },
            { Link: 'Violet (A)', FileName: 'SE Violet 2021 Split 2.png', SortDate: '2021-08-01' },
            { Link: 'Violet (A)', FileName: 'GFL Violet.jpg', SortDate: '2015-01-01' },
        ])
        expect(fileOf(map.get('Violet (A)'))).toBe('SE_Violet_2021_Split_2.png')
    })

    test('uses the tournament date when SortDate is empty', () => {
        const map = buildPlayerPhotoMap([
            { Link: '666 (A)', FileName: '9G 666.png', SortDate: '2026-01-25', TournamentDate: null },
            { Link: '666 (A)', FileName: '9G 666 VCS 2026 Spring.png', SortDate: null, TournamentDate: '2026-02-28' },
            { Link: '666 (A)', FileName: '9G 666 VCS 2026 Spring Playoffs.png', SortDate: null, TournamentDate: '2026-03-24' },
        ])
        expect(fileOf(map.get('666 (A)'))).toBe('9G_666_VCS_2026_Spring_Playoffs.png')
    })

    test('falls back to the year in the filename when SortDate is empty', () => {
        const map = buildPlayerPhotoMap([
            { Link: 'Faker', FileName: 'T1 Faker 2026 Split 1.png', SortDate: null },
            { Link: 'Faker', FileName: 'SKT Faker 2015.png', SortDate: null },
        ])
        expect(fileOf(map.get('Faker'))).toBe('T1_Faker_2026_Split_1.png')
    })
})

describe('assignPlayerSlugs', () => {
    const row = (id: number, name: string) => ({ _pageID: id, ID: name, Player: name, OverviewPage: name })

    test('keeps the slug an existing player already has', () => {
        const slugs = assignPlayerSlugs(
            [row(5, 'Poro'), row(3, 'Poro')],
            new Map([
                [5, 'poro'],
                [3, 'poro-2'],
            ]),
        )
        expect(slugs.get(5)).toBe('poro')
        expect(slugs.get(3)).toBe('poro-2')
    })

    // Regression: "Cat 2" owns cat-2, so the second "Cat" crashed the sync every run.
    test('skips slugs other players already own, including other bases', () => {
        const slugs = assignPlayerSlugs(
            [row(1, 'Cat'), row(2, 'Cat 2'), row(3, 'Cat'), row(4, 'Cat')],
            new Map([
                [1, 'cat'],
                [2, 'cat-2'],
            ]),
        )
        expect(slugs.get(3)).toBe('cat-1')
        expect(slugs.get(4)).toBe('cat-3')
    })

    test('gives a renamed player a slug for the new name and frees the old one', () => {
        const slugs = assignPlayerSlugs(
            [row(10, 'Poro'), row(11, 'Zero')],
            new Map([
                [10, 'zero'],
                [20, 'poro'],
            ]),
        )
        expect(slugs.get(10)).toBe('poro-1')
        expect(slugs.get(11)).toBe('zero')
    })

    test('treats manual and mixed-case slugs as taken', () => {
        const slugs = assignPlayerSlugs(
            [row(7, 'NeedyHenry'), row(8, 'Gosu')],
            new Map([
                [-1, 'needyhenry'],
                [-2, 'Gosu'],
            ]),
        )
        expect(slugs.get(7)).toBe('needyhenry-1')
        expect(slugs.get(8)).toBe('gosu-1')
    })
})

describe('decodeHtmlEntities', () => {
    test('decodes the entities Cargo escapes', () => {
        expect(decodeHtmlEntities('Fnatic &amp; Co &lt;3 &quot;x&quot; it&#039;s')).toBe('Fnatic & Co <3 "x" it\'s')
    })

    test('decodes numeric and named entities beyond the basic five', () => {
        expect(decodeHtmlEntities('it&#39;s &#x27;Pok&eacute;mon&#x27; &#x17D;')).toBe("it's 'Pokémon' Ž")
    })

    test('decodes once, so an escaped entity stays literal', () => {
        expect(decodeHtmlEntities('&amp;lt;b&amp;gt;')).toBe('&lt;b&gt;')
    })

    test('turns a non-breaking space into a plain space so names and slugs keep matching', () => {
        expect(decodeHtmlEntities('Team&nbsp;Liquid')).toBe('Team Liquid')
    })

    test('stringifies numbers and treats a missing value as empty', () => {
        expect(decodeHtmlEntities(5287052)).toBe('5287052')
        expect(decodeHtmlEntities(null)).toBe('')
        expect(decodeHtmlEntities(undefined)).toBe('')
    })
})

describe('wikiImageUrl', () => {
    // Regression: Herdyn's infobox image is written "esubaherdyn.jpg", but the file is
    // stored as "Esubaherdyn.jpg", so the lowercase hash path returned 404.
    test('capitalises the first letter like MediaWiki does', () => {
        expect(wikiImageUrl('esubaherdyn.jpg')).toEndWith('/b/b5/Esubaherdyn.jpg')
    })

    test('keeps already-capitalised names and replaces spaces', () => {
        expect(wikiImageUrl('T1 Faker 2026 LCK Cup.png')).toContain('/T1_Faker_2026_LCK_Cup.png')
    })
})

describe('selectWomenLeaguePlayerIds', () => {
    test("flags a player with two or more women's events regardless of totals", () => {
        expect(
            selectWomenLeaguePlayerIds(
                new Map([
                    [1, 2],
                    [2, 5],
                ]),
                new Map(),
            ),
        ).toEqual([1, 2])
    })

    test('flags a single-event player whose whole history is short', () => {
        expect(selectWomenLeaguePlayerIds(new Map([[1, 1]]), new Map([[1, 14]]))).toEqual([1])
    })

    // Dragoon: one women's event out of 91 tournaments is a stand-in, not a league player.
    test('skips a single-event player with a long history', () => {
        expect(selectWomenLeaguePlayerIds(new Map([[1, 1]]), new Map([[1, 15]]))).toEqual([])
    })

    // Regression: a missing total defaulted to 1, so a failed or partial totals query
    // flagged every single-event player, and the flag is never cleared by a later sync.
    test('skips a single-event player whose total is unknown', () => {
        expect(
            selectWomenLeaguePlayerIds(
                new Map([
                    [1, 1],
                    [2, 1],
                    [3, 3],
                ]),
                new Map([[2, 4]]),
            ),
        ).toEqual([2, 3])
    })
})

describe('insertChunked', () => {
    // Regression: team social links and team-league rows were written inside an empty
    // catch, so a failed write left no trace and the "synced" total still counted it.
    const log = createLogger('insert-chunked-test')

    test('logs the row that failed and counts only the rows that were saved', async () => {
        const errorLog = spyOn(log, 'error')
        const saved: number[] = []

        const count = await insertChunked(log, 'Team leagues', [1, 2, 3], (chunk) => {
            if (chunk.includes(2)) return Promise.reject(new Error('violates foreign key constraint'))
            saved.push(...chunk)
            return Promise.resolve()
        })

        const calls = errorLog.mock.calls as [{ err: Error; row: unknown }, string][]
        errorLog.mockRestore()

        expect(saved).toEqual([1, 3])
        expect(count).toBe(2)
        expect(calls).toHaveLength(1)
        expect(calls[0]![0].row).toBe(2)
        expect(calls[0]![0].err.message).toBe('violates foreign key constraint')
        expect(calls[0]![1]).toBe('Team leagues: 2 failed')
    })

    test('says why a chunk had to be retried row by row, even when every row then saves', async () => {
        const warnLog = spyOn(log, 'warn')
        const errorLog = spyOn(log, 'error')
        let calls = 0

        const count = await insertChunked(log, 'Team social links', ['a', 'b'], () =>
            calls++ === 0 ? Promise.reject(new Error('connection terminated')) : Promise.resolve(),
        )

        const warned = warnLog.mock.calls as [{ err: Error }, string][]
        const errors = errorLog.mock.calls.length
        warnLog.mockRestore()
        errorLog.mockRestore()

        expect(count).toBe(2)
        expect(errors).toBe(0)
        expect(warned).toHaveLength(1)
        expect(warned[0]![0].err.message).toBe('connection terminated')
        expect(warned[0]![1]).toBe('Team social links: chunk of 2 failed, saving row by row')
    })

    test('counts every row of a chunk that saved in one statement', async () => {
        expect(await insertChunked(log, 'Team leagues', [1, 2, 3], async () => {})).toBe(3)
    })
})
