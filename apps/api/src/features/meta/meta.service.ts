import type { RouteMeta } from '@prosbase/shared/api'

import { SUMMONER_REGIONS } from '@prosbase/shared/constants'

import { findChampionBySlug } from '../../lib/champions.ts'
import { createLogger } from '../../logger.ts'
import {
    ESPORTS_ID_PATTERN,
    findEsportsMatch,
} from '../esports/esports.service.ts'
import {
    findLeagueBySlug,
    findTeamBySlug,
} from '../game-data/game-data.service.ts'
import { playerHasPentakills } from '../players/pentakills.service.ts'
import { findPlayerMetaBySlug } from '../players/profile.service.ts'
import { patchExists } from '../probuilds/probuilds.service.ts'
import {
    championMeta,
    esportsMatchMeta,
    leagueMeta,
    notFoundMeta,
    patchProbuildsMeta,
    playerMeta,
    type PlayerTab,
    playerTabMeta,
    redirectMeta,
    regionLeaderboardMeta,
    roleProsMeta,
    staticMeta,
    teamMeta,
    unavailableMeta,
} from './meta-templates.ts'

const log = createLogger('meta')

const PLAYER_TABS = new Set<PlayerTab>([
    'live',
    'pentakills',
    'probuilds',
    'records',
    'stats',
])

export interface MetaLoaders {
    champion(
        slug: string
    ): Promise<null | { id: string; name: string; title: null | string }>
    esportsMatch(matchId: string): Promise<null | {
        blockName: null | string
        league: string
        startTime: null | string
        teams: string[]
    }>
    league(slug: string): Promise<null | { name: string; teams: string[] }>
    patchExists(patch: string): Promise<boolean>
    player(slug: string): Promise<null | {
        hasSummoners: boolean
        photo: null | string
        realName: null | string
        role: null | string
        rosterName: null | string
        slug: string
        teamName: null | string
    }>
    playerHasPentakills(slug: string): Promise<boolean>
    team(slug: string): Promise<null | {
        name: string
        regionCode: null | string
        roster: string[]
        shortName: null | string
    }>
}

function withPlayerPhoto(meta: RouteMeta, photo: null | string): RouteMeta {
    return photo ? { ...meta, playerPhoto: photo } : meta
}

const defaultLoaders: MetaLoaders = {
    champion: async slug => {
        const champion = await findChampionBySlug(slug)
        return champion
            ? { id: champion.id, name: champion.name, title: champion.title }
            : null
    },
    esportsMatch: async matchId => {
        const m = await findEsportsMatch(matchId)
        if (!m) return null
        return {
            blockName: m.blockName,
            league: m.league.name,
            startTime: m.startTime,
            teams: m.teams.map(t => t.name),
        }
    },
    league: async slug => {
        const l = await findLeagueBySlug(slug)
        if (!l?.name) return null
        return {
            name: l.name,
            teams: l.teams
                .map(t => t.name)
                .filter((name): name is string => Boolean(name))
                .slice(0, 12),
        }
    },
    patchExists: patch => patchExists(patch),
    player: slug => findPlayerMetaBySlug(slug),
    playerHasPentakills: slug => playerHasPentakills(slug),
    team: async slug => {
        const t = await findTeamBySlug(slug)
        if (!t?.name) return null
        return {
            name: t.name,
            regionCode: t.regionCode ?? null,
            roster: t.players
                .map(p => p.rosterName ?? p.realName)
                .filter((name): name is string => Boolean(name))
                .slice(0, 10),
            shortName: t.shortName ?? null,
        }
    },
}

export async function resolveMeta(
    siteUrl: string,
    path: string,
    loaders: MetaLoaders = defaultLoaders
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
                ? redirectMeta(siteUrl, `/player/${legacy.slug}`)
                : notFoundMeta(siteUrl, path)
        }

        if (!slug || parts.length > 3) return notFoundMeta(siteUrl, path)

        if (head === '/player') {
            const p = await loaders.player(slug)
            if (!p) return notFoundMeta(siteUrl, path)

            const canonicalPath = `/player/${p.slug}${tab ? `/${tab}` : ''}`
            if (p.slug !== slug) return redirectMeta(siteUrl, canonicalPath)
            if (!tab)
                return withPlayerPhoto(
                    playerMeta(siteUrl, canonicalPath, p),
                    p.photo
                )
            if (!PLAYER_TABS.has(tab as PlayerTab))
                return notFoundMeta(siteUrl, path)

            const name = p.rosterName || p.realName || 'Player'
            const hasPentakills =
                tab === 'pentakills'
                    ? p.hasSummoners &&
                      (await loaders.playerHasPentakills(slug))
                    : false
            const tabMeta = playerTabMeta(
                siteUrl,
                canonicalPath,
                tab as PlayerTab,
                {
                    hasPentakills,
                    hasSummoners: p.hasSummoners,
                    name,
                }
            )
            return withPlayerPhoto(tabMeta, p.photo)
        }

        if (head === '/probuilds' && slug === 'patch' && tab) {
            return (await loaders.patchExists(tab))
                ? patchProbuildsMeta(siteUrl, path, tab)
                : notFoundMeta(siteUrl, path)
        }

        if (head === '/esports' && slug === 'match' && tab) {
            const m = ESPORTS_ID_PATTERN.test(tab)
                ? await loaders.esportsMatch(tab)
                : null
            return m
                ? esportsMatchMeta(siteUrl, path, m)
                : notFoundMeta(siteUrl, path)
        }

        if (tab) return notFoundMeta(siteUrl, path)

        if (head === '/pros') {
            return (
                roleProsMeta(siteUrl, path, slug) ?? notFoundMeta(siteUrl, path)
            )
        }
        if (head === '/leaderboards') {
            const region = SUMMONER_REGIONS.find(
                entry => entry.code.toLowerCase() === slug.toLowerCase()
            )
            return region
                ? regionLeaderboardMeta(siteUrl, path, region)
                : notFoundMeta(siteUrl, path)
        }

        if (head === '/teams') {
            const t = await loaders.team(slug)
            return t ? teamMeta(siteUrl, path, t) : notFoundMeta(siteUrl, path)
        }
        if (head === '/leagues') {
            const l = await loaders.league(slug)
            return l
                ? leagueMeta(siteUrl, path, l)
                : notFoundMeta(siteUrl, path)
        }
        if (head === '/champions') {
            const c = await loaders.champion(slug)
            if (!c) return notFoundMeta(siteUrl, path)

            const canonicalPath = `/champions/${c.id}`
            return c.id === slug
                ? {
                      ...championMeta(siteUrl, canonicalPath, c),
                      championId: c.id,
                  }
                : redirectMeta(siteUrl, canonicalPath)
        }

        return notFoundMeta(siteUrl, path)
    } catch (error) {
        log.error({ err: error, path }, `Could not resolve ${path}`)
        return unavailableMeta(siteUrl, path)
    }
}
