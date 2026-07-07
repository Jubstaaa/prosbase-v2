import type { RouteMeta } from '@prosbase/types'
import {
    championMeta,
    defaultMeta,
    leagueMeta,
    playerMeta,
    staticMeta,
    teamMeta,
} from '../lib/meta-templates.ts'
import { getPlayerBySlug } from './player.service.ts'
import { getLeagueBySlug, getTeamBySlug } from './game-data.service.ts'

export interface MetaLoaders {
    player(slug: string): Promise<{ rosterName: string | null; realName: string | null; teamName: string | null; role: string | null } | null>
    team(slug: string): Promise<{ name: string; shortName: string | null } | null>
    league(slug: string): Promise<{ name: string } | null>
    champion(slug: string): Promise<{ name: string; title: string | null } | null>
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
        }
    },
    team: async (slug) => {
        const t = await getTeamBySlug(slug)
        if (!t || !t.name) return null
        return { name: t.name, shortName: t.shortName ?? null }
    },
    league: async (slug) => {
        const l = await getLeagueBySlug(slug)
        if (!l || !l.name) return null
        return { name: l.name }
    },
    champion: async (slug) => {
        const map = await loadChampionMap()
        return map[slug.toLowerCase()] ?? null
    },
}

function firstSegment(path: string): { head: string; slug: string | null } {
    const parts = path.split('/').filter(Boolean)
    return { head: `/${parts[0] ?? ''}`, slug: parts[1] ?? null }
}

export async function resolveMeta(
    siteUrl: string,
    path: string,
    loaders: MetaLoaders = defaultLoaders,
): Promise<RouteMeta> {
    try {
        const staticHit = staticMeta(siteUrl, path)
        if (staticHit) return staticHit

        const { head, slug } = firstSegment(path)

        if (slug) {
            if (head === '/player') {
                const p = await loaders.player(slug)
                if (p) return playerMeta(siteUrl, path, p)
            } else if (head === '/teams') {
                const t = await loaders.team(slug)
                if (t) return teamMeta(siteUrl, path, t)
            } else if (head === '/leagues') {
                const l = await loaders.league(slug)
                if (l) return leagueMeta(siteUrl, path, l)
            } else if (head === '/champions') {
                const c = await loaders.champion(slug)
                if (c) return championMeta(siteUrl, path, c)
            }
        }

        return defaultMeta(siteUrl, path)
    } catch {
        return defaultMeta(siteUrl, path)
    }
}
