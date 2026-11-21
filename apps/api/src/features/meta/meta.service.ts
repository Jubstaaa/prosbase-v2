import type { RouteMeta } from '@prosbase/shared'
import { SUMMONER_REGIONS } from '@prosbase/shared'
import {
    championMeta,
    esportsMatchMeta,
    leagueMeta,
    notFoundMeta,
    patchProbuildsMeta,
    playerMeta,
    playerTabMeta,
    redirectMeta,
    regionLeaderboardMeta,
    roleProsMeta,
    staticMeta,
    teamMeta,
    unavailableMeta,
    type PlayerTab,
} from './meta-templates.ts'
import { findChampionBySlug } from '../../lib/champions.ts'
import { playerHasPentakills } from '../players/pentakills.service.ts'
import { findPlayerMetaBySlug } from '../players/profile.service.ts'
import { patchExists } from '../probuilds/probuilds.service.ts'
import { findLeagueBySlug, findTeamBySlug } from '../game-data/game-data.service.ts'
import { ESPORTS_ID_PATTERN, findEsportsMatch } from '../esports/esports.service.ts'
import { createLogger } from '../../logger.ts'

const log = createLogger('meta')

const PLAYER_TABS: PlayerTab[] = ['stats', 'probuilds', 'records', 'pentakills', 'live']

function withPlayerPhoto(meta: RouteMeta, photo: string | null): RouteMeta {
    return photo ? { ...meta, playerPhoto: photo } : meta
}

export interface MetaLoaders {
    player(slug: string): Promise<{
        slug: string
        rosterName: string | null
        realName: string | null
        teamName: string | null
        role: string | null
        photo: string | null
        hasSummoners: boolean
    } | null>
    team(slug: string): Promise<{ name: string; shortName: string | null; regionCode: string | null; roster: string[] } | null>
    league(slug: string): Promise<{ name: string; teams: string[] } | null>
    champion(slug: string): Promise<{ id: string; name: string; title: string | null } | null>
    esportsMatch(matchId: string): Promise<{ teams: string[]; league: string; blockName: string | null; startTime: string | null } | null>
    playerHasPentakills(slug: string): Promise<boolean>
    patchExists(patch: string): Promise<boolean>
}

const defaultLoaders: MetaLoaders = {
    player: (slug) => findPlayerMetaBySlug(slug),
    team: async (slug) => {
        const t = await findTeamBySlug(slug)
        if (!t || !t.name) return null
        return {
            name: t.name,
            shortName: t.shortName ?? null,
            regionCode: t.regionCode ?? null,
            roster: (t.players ?? [])
                .map((p) => p.rosterName ?? p.realName)
                .filter((name): name is string => Boolean(name))
                .slice(0, 10),
        }
    },
    league: async (slug) => {
        const l = await findLeagueBySlug(slug)
        if (!l || !l.name) return null
        return {
            name: l.name,
            teams: (l.teams ?? [])
                .map((t) => t.name)
                .filter((name): name is string => Boolean(name))
                .slice(0, 12),
        }
    },
    champion: async (slug) => {
        const champion = await findChampionBySlug(slug)
        return champion ? { id: champion.id, name: champion.name, title: champion.title } : null
    },
    esportsMatch: async (matchId) => {
        const m = await findEsportsMatch(matchId)
        if (!m) return null
        return { teams: m.teams.map((t) => t.name), league: m.league.name, blockName: m.blockName, startTime: m.startTime }
    },
    playerHasPentakills: (slug) => playerHasPentakills(slug),
    patchExists: (patch) => patchExists(patch),
}

export async function resolveMeta(siteUrl: string, path: string, loaders: MetaLoaders = defaultLoaders): Promise<RouteMeta> {
    try {
        const staticHit = staticMeta(siteUrl, path)
        if (staticHit) return staticHit

        const parts = path.split('/').filter(Boolean)
        const head = `/${parts[0] ?? ''}`
        const slug = parts[1] ?? null
        const tab = parts[2] ?? null

        if (parts.length === 1 && parts[0]) {
            const legacy = await loaders.player(parts[0])
            return legacy ? redirectMeta(siteUrl, `/player/${legacy.slug}`) : notFoundMeta(siteUrl, path)
        }

        if (!slug || parts.length > 3) return notFoundMeta(siteUrl, path)

        if (head === '/player') {
            const p = await loaders.player(slug)
            if (!p) return notFoundMeta(siteUrl, path)
            // Slugs resolve in any casing; other casings 301 to the stored one.
            const canonicalPath = `/player/${p.slug}${tab ? `/${tab}` : ''}`
            if (p.slug !== slug) return redirectMeta(siteUrl, canonicalPath)
            if (!tab) return withPlayerPhoto(playerMeta(siteUrl, canonicalPath, p), p.photo)
            if (!PLAYER_TABS.includes(tab as PlayerTab)) return notFoundMeta(siteUrl, path)

            const name = p.rosterName || p.realName || 'Player'
            const hasPentakills = tab === 'pentakills' ? p.hasSummoners && (await loaders.playerHasPentakills(slug)) : false
            const tabMeta = playerTabMeta(siteUrl, canonicalPath, tab as PlayerTab, {
                name,
                hasSummoners: p.hasSummoners,
                hasPentakills,
            })
            return withPlayerPhoto(tabMeta, p.photo)
        }

        // /probuilds/patch/:patch is the only other three-segment route.
        if (head === '/probuilds' && slug === 'patch' && tab) {
            return (await loaders.patchExists(tab)) ? patchProbuildsMeta(siteUrl, path, tab) : notFoundMeta(siteUrl, path)
        }

        if (head === '/esports' && slug === 'match' && tab) {
            const m = ESPORTS_ID_PATTERN.test(tab) ? await loaders.esportsMatch(tab) : null
            return m ? esportsMatchMeta(siteUrl, path, m) : notFoundMeta(siteUrl, path)
        }

        if (tab) return notFoundMeta(siteUrl, path)

        if (head === '/pros') {
            return roleProsMeta(siteUrl, path, slug) ?? notFoundMeta(siteUrl, path)
        }
        if (head === '/leaderboards') {
            const region = SUMMONER_REGIONS.find((entry) => entry.code.toLowerCase() === slug.toLowerCase())
            return region ? regionLeaderboardMeta(siteUrl, path, region) : notFoundMeta(siteUrl, path)
        }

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
            if (!c) return notFoundMeta(siteUrl, path)
            // Links use Data Dragon's id ("Ahri"); other casings 301 to it, as player slugs do.
            const canonicalPath = `/champions/${c.id}`
            return c.id === slug ? { ...championMeta(siteUrl, canonicalPath, c), championId: c.id } : redirectMeta(siteUrl, canonicalPath)
        }

        return notFoundMeta(siteUrl, path)
    } catch (error) {
        log.error({ err: error, path }, `Could not resolve ${path}`)
        return unavailableMeta(siteUrl, path)
    }
}
