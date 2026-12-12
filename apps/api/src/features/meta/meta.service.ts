import type { RouteMeta } from '@prosbase/shared/api'

import { SUMMONER_REGIONS } from '@prosbase/shared/constants'

import { findChampionBySlug } from '@/domain/champions.ts'
import { createLogger } from '@/logger.ts'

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
import { championMeta } from './templates/champion.ts'
import { esportsMatchMeta } from './templates/esports-match.ts'
import { regionLeaderboardMeta } from './templates/leaderboards.ts'
import { leagueMeta } from './templates/league.ts'
import {
    playerMeta,
    type PlayerTab,
    playerTabMeta,
} from './templates/player.ts'
import { patchProbuildsMeta } from './templates/probuilds.ts'
import { roleProsMeta } from './templates/pros.ts'
import { staticMeta } from './templates/static-routes.ts'
import {
    notFoundMeta,
    redirectMeta,
    unavailableMeta,
} from './templates/status-pages.ts'
import { teamMeta } from './templates/team.ts'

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

interface MetaRequest {
    loaders: MetaLoaders
    path: string
    siteUrl: string
    slug: string
    tab: null | string
}

type MetaResolver = (request: MetaRequest) => Promise<RouteMeta> | RouteMeta

async function resolveChampion({
    loaders,
    path,
    siteUrl,
    slug,
}: MetaRequest): Promise<RouteMeta> {
    const champion = await loaders.champion(slug)
    if (!champion) return notFoundMeta(siteUrl, path)

    const canonicalPath = `/champions/${champion.id}`
    return champion.id === slug
        ? {
              ...championMeta(siteUrl, canonicalPath, champion),
              championId: champion.id,
          }
        : redirectMeta(siteUrl, canonicalPath)
}

async function resolveEsports({
    loaders,
    path,
    siteUrl,
    slug,
    tab,
}: MetaRequest): Promise<RouteMeta> {
    if (slug !== 'match' || !tab) return notFoundMeta(siteUrl, path)

    const match = ESPORTS_ID_PATTERN.test(tab)
        ? await loaders.esportsMatch(tab)
        : null
    return match
        ? esportsMatchMeta(siteUrl, path, match)
        : notFoundMeta(siteUrl, path)
}

function resolveLeaderboard({ path, siteUrl, slug }: MetaRequest): RouteMeta {
    const region = SUMMONER_REGIONS.find(
        entry => entry.code.toLowerCase() === slug.toLowerCase()
    )
    return region
        ? regionLeaderboardMeta(siteUrl, path, region)
        : notFoundMeta(siteUrl, path)
}

async function resolveLeague({
    loaders,
    path,
    siteUrl,
    slug,
}: MetaRequest): Promise<RouteMeta> {
    const league = await loaders.league(slug)
    return league
        ? leagueMeta(siteUrl, path, league)
        : notFoundMeta(siteUrl, path)
}

async function resolvePlayer({
    loaders,
    path,
    siteUrl,
    slug,
    tab,
}: MetaRequest): Promise<RouteMeta> {
    const player = await loaders.player(slug)
    if (!player) return notFoundMeta(siteUrl, path)

    const canonicalPath = `/player/${encodeURIComponent(player.slug)}${tab ? `/${tab}` : ''}`
    if (player.slug !== slug) return redirectMeta(siteUrl, canonicalPath)
    if (!tab)
        return withPlayerPhoto(
            playerMeta(siteUrl, canonicalPath, player),
            player.photo
        )
    if (!PLAYER_TABS.has(tab as PlayerTab)) return notFoundMeta(siteUrl, path)

    const hasPentakills =
        tab === 'pentakills'
            ? player.hasSummoners && (await loaders.playerHasPentakills(slug))
            : false
    const tabMeta = playerTabMeta(siteUrl, canonicalPath, tab as PlayerTab, {
        hasPentakills,
        hasSummoners: player.hasSummoners,
        name: player.rosterName || player.realName || 'Player',
    })
    return withPlayerPhoto(tabMeta, player.photo)
}

async function resolveProbuilds({
    loaders,
    path,
    siteUrl,
    slug,
    tab,
}: MetaRequest): Promise<RouteMeta> {
    if (slug !== 'patch' || !tab) return notFoundMeta(siteUrl, path)

    return (await loaders.patchExists(tab))
        ? patchProbuildsMeta(siteUrl, path, tab)
        : notFoundMeta(siteUrl, path)
}

function resolveRolePros({ path, siteUrl, slug }: MetaRequest): RouteMeta {
    return roleProsMeta(siteUrl, path, slug) ?? notFoundMeta(siteUrl, path)
}

async function resolveTeam({
    loaders,
    path,
    siteUrl,
    slug,
}: MetaRequest): Promise<RouteMeta> {
    const team = await loaders.team(slug)
    return team ? teamMeta(siteUrl, path, team) : notFoundMeta(siteUrl, path)
}

function withoutTab(resolve: MetaResolver): MetaResolver {
    return request =>
        request.tab
            ? notFoundMeta(request.siteUrl, request.path)
            : resolve(request)
}

const RESOLVERS = new Map<string, MetaResolver>([
    ['champions', withoutTab(resolveChampion)],
    ['esports', resolveEsports],
    ['leaderboards', withoutTab(resolveLeaderboard)],
    ['leagues', withoutTab(resolveLeague)],
    ['player', resolvePlayer],
    ['probuilds', resolveProbuilds],
    ['pros', withoutTab(resolveRolePros)],
    ['teams', withoutTab(resolveTeam)],
])

export async function resolveMeta(
    siteUrl: string,
    path: string,
    loaders: MetaLoaders = defaultLoaders
): Promise<RouteMeta> {
    try {
        const staticHit = staticMeta(siteUrl, path)
        if (staticHit) return staticHit

        const segments = decodedSegments(path)
        if (!segments) return notFoundMeta(siteUrl, path)
        const [head, slug, tab = null, ...rest] = segments

        if (head && !slug)
            return await resolveLegacyPlayer(siteUrl, path, head, loaders)
        if (!head || !slug || rest.length > 0)
            return notFoundMeta(siteUrl, path)

        const resolve = RESOLVERS.get(head)
        return resolve
            ? await resolve({ loaders, path, siteUrl, slug, tab })
            : notFoundMeta(siteUrl, path)
    } catch (error) {
        log.error({ err: error, path }, `Could not resolve ${path}`)
        return unavailableMeta(siteUrl, path)
    }
}

function decodedSegments(path: string): null | string[] {
    try {
        return path.split('/').filter(Boolean).map(decodeURIComponent)
    } catch {
        return null
    }
}

async function resolveLegacyPlayer(
    siteUrl: string,
    path: string,
    slug: string,
    loaders: MetaLoaders
): Promise<RouteMeta> {
    const legacy = await loaders.player(slug)
    return legacy
        ? redirectMeta(siteUrl, `/player/${legacy.slug}`)
        : notFoundMeta(siteUrl, path)
}
