import { describe, expect, test } from 'bun:test'
import { resolveMeta, type MetaLoaders } from './meta.service.ts'

const SITE = 'https://prosbase.com'

const loaders: MetaLoaders = {
    player: async (slug) =>
        slug === 'remix'
            ? { rosterName: 'Remix', realName: 'R', teamName: 'Fnatic', role: 'MID' }
            : null,
    team: async (slug) => (slug === 't1' ? { name: 'T1', shortName: 'T1' } : null),
    league: async (slug) => (slug === 'lck' ? { name: 'LCK' } : null),
    champion: async (slug) =>
        slug === 'Ahri' ? { name: 'Ahri', title: 'the Nine-Tailed Fox' } : null,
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
