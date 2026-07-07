import { describe, expect, test } from 'bun:test'
import { resolveMeta, type MetaLoaders } from './meta.service.ts'

const SITE = 'https://prosbase.com'

const loaders: MetaLoaders = {
    player: async (slug) =>
        slug === 'remix'
            ? { rosterName: 'Remix', realName: 'R', teamName: 'Fnatic', role: 'MID', hasSummoners: true }
            : slug === 'nopenta'
            ? { rosterName: 'NoPenta', realName: null, teamName: null, role: null, hasSummoners: true }
            : slug === 'pentaonly'
            ? { rosterName: 'PentaOnly', realName: null, teamName: null, role: null, hasSummoners: false }
            : null,
    team: async (slug) => (slug === 't1' ? { name: 'T1', shortName: 'T1' } : null),
    league: async (slug) => (slug === 'lck' ? { name: 'LCK' } : null),
    champion: async (slug) =>
        slug === 'Ahri' ? { name: 'Ahri', title: 'the Nine-Tailed Fox' } : null,
    playerHasPentakills: async (slug) => slug === 'remix' || slug === 'pentaonly',
}

describe('resolveMeta', () => {
    test('static route', async () => {
        const meta = await resolveMeta(SITE, '/probuilds', loaders)
        expect(meta.title).toContain('Pro Builds')
        expect(meta.noindex).toBeUndefined()
    })

    test('player detail', async () => {
        const meta = await resolveMeta(SITE, '/player/remix', loaders)
        expect(meta.title).toBe('Remix — Pro Builds & Stats | Prosbase')
    })

    test('unresolved player slug -> default noindex', async () => {
        const meta = await resolveMeta(SITE, '/player/ghost', loaders)
        expect(meta.noindex).toBe(true)
        expect(meta.canonical).toBe('https://prosbase.com/player/ghost')
    })

    test('team detail', async () => {
        const meta = await resolveMeta(SITE, '/teams/t1', loaders)
        expect(meta.title).toBe('T1 — Roster & Pro Builds | Prosbase')
    })

    test('league detail', async () => {
        const meta = await resolveMeta(SITE, '/leagues/lck', loaders)
        expect(meta.title).toBe('LCK — Teams & Players | Prosbase')
    })

    test('champion detail', async () => {
        const meta = await resolveMeta(SITE, '/champions/Ahri', loaders)
        expect(meta.title).toContain('Ahri Pro Builds')
    })

    test('dashboard -> noindex', async () => {
        const meta = await resolveMeta(SITE, '/dashboard/players', loaders)
        expect(meta.noindex).toBe(true)
    })

    test('unknown path -> noindex default', async () => {
        const meta = await resolveMeta(SITE, '/totally/unknown', loaders)
        expect(meta.noindex).toBe(true)
    })

    test('player probuilds tab', async () => {
        const meta = await resolveMeta(SITE, '/player/remix/probuilds', loaders)
        expect(meta.title).toBe('Remix Probuilds — Items, Runes & Skill Order | Prosbase')
        expect(meta.noindex).toBeUndefined()
    })

    test('player pentakills tab indexable when player has pentakills', async () => {
        const meta = await resolveMeta(SITE, '/player/remix/pentakills', loaders)
        expect(meta.noindex).toBeUndefined()
    })

    test('pentakills tab noindex when player has none', async () => {
        const meta = await resolveMeta(SITE, '/player/nopenta/pentakills', loaders)
        expect(meta.noindex).toBe(true)
    })

    test('pentakills tab noindex when player has pentakills but no summoners', async () => {
        const meta = await resolveMeta(SITE, '/player/pentaonly/pentakills', loaders)
        expect(meta.noindex).toBe(true)
    })

    test('player live tab always noindex', async () => {
        const meta = await resolveMeta(SITE, '/player/remix/live', loaders)
        expect(meta.title).toBe('Remix Live Game | Prosbase')
        expect(meta.noindex).toBe(true)
    })

    test('unknown player tab -> default noindex', async () => {
        const meta = await resolveMeta(SITE, '/player/remix/bogus', loaders)
        expect(meta.noindex).toBe(true)
    })

    test('tab on unresolved player -> default noindex', async () => {
        const meta = await resolveMeta(SITE, '/player/ghost/probuilds', loaders)
        expect(meta.noindex).toBe(true)
    })

    test('bare player still works', async () => {
        const meta = await resolveMeta(SITE, '/player/remix', loaders)
        expect(meta.title).toBe('Remix — Pro Builds & Stats | Prosbase')
    })

    test('loader throwing falls back to default (never rejects)', async () => {
        const throwing: MetaLoaders = {
            ...loaders,
            player: async () => {
                throw new Error('db down')
            },
        }
        const meta = await resolveMeta(SITE, '/player/remix', throwing)
        expect(meta.noindex).toBe(true)
    })
})
