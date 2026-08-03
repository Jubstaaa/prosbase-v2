import type { RouteMeta } from '@prosbase/types'
import {
    championMeta,
    leagueMeta,
    notFoundMeta,
    playerMeta,
    playerTabMeta,
    redirectMeta,
    staticMeta,
    teamMeta,
    unavailableMeta,
    type PlayerTab,
} from '../lib/meta-templates.ts'
import { getPlayerBySlug, playerHasPentakills } from './player.service.ts'
import { getLeagueBySlug, getTeamBySlug } from './game-data.service.ts'

const PLAYER_TABS: PlayerTab[] = ['stats', 'probuilds', 'records', 'pentakills', 'live']

export interface MetaLoaders {
    player(slug: string): Promise<{ rosterName: string | null; realName: string | null; teamName: string | null; role: string | null; hasSummoners: boolean } | null>
    team(slug: string): Promise<{ name: string; shortName: string | null; regionCode: string | null; roster: string[] } | null>
    league(slug: string): Promise<{ name: string; teams: string[] } | null>
    champion(slug: string): Promise<{ name: string; title: string | null } | null>
    playerHasPentakills(slug: string): Promise<boolean>
}

let championMapCache: { at: number; map: Record<string, { name: string; title: string | null }> } | null = null
const CHAMPION_TTL_MS = 24 * 60 * 60 * 1000

async function loadChampionMap(): Promise<Record<string, { name: string; title: string | null }>> {
    if (championMapCache && Date.now() - championMapCache.at < CHAMPION_TTL_MS) {
        return championMapCache.map
    }
    const versionsRes = await fetch('https://ddragon.leagueoflegends.com/api/versions.json')
    const versions = (await versionsRes.json()) as string[]
    const version = versions[0]
    const res = await fetch(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion.json`)
    const json = (await res.json()) as { data?: Record<string, { id: string; name: string; title: string }> }
    const map: Record<string, { name: string; title: string | null }> = {}
    for (const champ of Object.values(json.data ?? {})) {
        map[champ.id.toLowerCase()] = { name: champ.name, title: champ.title ?? null }
    }
    championMapCache = { at: Date.now(), map }
    return map
}

export const defaultLoaders: MetaLoaders = {
    player: async (slug) => {
        const p = await getPlayerBySlug(slug)
        if (!p) return null
        return {
            rosterName: p.rosterName ?? null,
            realName: p.realName ?? null,
            teamName: p.team?.name ?? null,
            role: p.role ?? null,
            hasSummoners: (p.summoners?.length ?? 0) > 0,
        }
    },
    team: async (slug) => {
        const t = await getTeamBySlug(slug)
        if (!t || !t.name) return null
        return {
            name: t.name,
            shortName: t.shortName ?? null,
            regionCode: t.regionCode ?? null,
            roster: (t.players ?? [])
                .map(p => p.rosterName ?? p.realName)
                .filter((name): name is string => Boolean(name))
                .slice(0, 10),
        }
    },
    league: async (slug) => {
        const l = await getLeagueBySlug(slug)
        if (!l || !l.name) return null
        return {
            name: l.name,
            teams: (l.teams ?? [])
                .map(t => t.name)
                .filter((name): name is string => Boolean(name))
                .slice(0, 12),
        }
    },
    champion: async (slug) => {
        const map = await loadChampionMap()
        return map[slug.toLowerCase()] ?? null
    },
    playerHasPentakills: (slug) => playerHasPentakills(slug),
}

export async function resolveMeta(
    siteUrl: string,
    path: string,
    loaders: MetaLoaders = defaultLoaders,
): Promise<RouteMeta> {
    try {
        const staticHit = staticMeta(siteUrl, path)
        if (staticHit) return staticHit

        const parts = path.split('/').filter(Boolean)
        const head = `/${parts[0] ?? ''}`
        const slug = parts[1] ?? null
        const tab = parts[2] ?? null

        if (parts.length === 1 && parts[0]) {
            const legacy = await loaders.player(parts[0])
            return legacy
                ? redirectMeta(siteUrl, `/player/${parts[0]}`)
                : notFoundMeta(siteUrl, path)
        }

        if (!slug || parts.length > 3) return notFoundMeta(siteUrl, path)

        if (head === '/player') {
            const p = await loaders.player(slug)
            if (!p) return notFoundMeta(siteUrl, path)
            if (!tab) return playerMeta(siteUrl, path, p)
            if (!PLAYER_TABS.includes(tab as PlayerTab)) return notFoundMeta(siteUrl, path)

            const name = p.rosterName || p.realName || 'Player'
            const hasPentakills = tab === 'pentakills'
                ? p.hasSummoners && await loaders.playerHasPentakills(slug)
                : false
            return playerTabMeta(siteUrl, path, tab as PlayerTab, {
                name,
                hasSummoners: p.hasSummoners,
                hasPentakills,
            })
        }

        if (tab) return notFoundMeta(siteUrl, path)

        if (head === '/teams') {
            const t = await loaders.team(slug)
            return t ? teamMeta(siteUrl, path, t) : notFoundMeta(siteUrl, path)
        }
        if (head === '/leagues') {
            const l = await loaders.league(slug)
            return l ? leagueMeta(siteUrl, path, l) : notFoundMeta(siteUrl, path)
        }
        if (head === '/champions') {
            const c = await loaders.champion(slug)
            return c ? championMeta(siteUrl, path, c) : notFoundMeta(siteUrl, path)
        }

        return notFoundMeta(siteUrl, path)
    } catch {
        return unavailableMeta(siteUrl, path)
    }
}
