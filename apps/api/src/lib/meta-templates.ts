import type { RouteMeta } from '@prosbase/types'

const BRAND = 'Prosbase'

export const OG_TYPES = [
    'default', 'probuilds', 'player', 'champion', 'team', 'league', 'pros', 'streams', 'live',
] as const

export function ogImageUrl(siteUrl: string, type: string): string {
    return `${trimSlash(siteUrl)}/og/${type}.png`
}

export function canonicalUrl(siteUrl: string, path: string): string {
    return `${trimSlash(siteUrl)}${path}`
}

function trimSlash(value: string): string {
    return value.replace(/\/+$/, '')
}

interface StaticEntry {
    title: string
    description: string
    og: string
}

const STATIC_ROUTES: Record<string, StaticEntry> = {
    '/': {
        title: `${BRAND} — LoL Pro Player Builds & Stats`,
        description: 'Live pro builds, leaderboards, pentakills and stats for League of Legends pro players.',
        og: 'default',
    },
    '/probuilds': {
        title: `Pro Builds — LoL Pro Player Builds | ${BRAND}`,
        description: 'Real-time item builds, runes and skill orders from professional League of Legends players.',
        og: 'probuilds',
    },
    '/pentakills': {
        title: `Pentakills — LoL Pro Pentakill Videos | ${BRAND}`,
        description: 'Watch pentakill highlight videos from professional League of Legends players.',
        og: 'default',
    },
    '/pros': {
        title: `Pro Players — LoL Pros & Stats | ${BRAND}`,
        description: 'Browse professional League of Legends players, their teams, ranks and builds.',
        og: 'pros',
    },
    '/teams': {
        title: `Teams — LoL Pro Teams & Rosters | ${BRAND}`,
        description: 'Explore professional League of Legends teams, rosters and league affiliations.',
        og: 'team',
    },
    '/champions': {
        title: `Champions — LoL Pro Builds by Champion | ${BRAND}`,
        description: 'Find pro builds, runes and item paths for every League of Legends champion.',
        og: 'champion',
    },
    '/leagues': {
        title: `Leagues — LoL Pro Leagues | ${BRAND}`,
        description: 'Professional League of Legends leagues, their teams and players.',
        og: 'league',
    },
    '/streams': {
        title: `Streams — Live LoL Pro Streams | ${BRAND}`,
        description: 'Watch live streams from professional League of Legends players.',
        og: 'streams',
    },
    '/live': {
        title: `Live Games — LoL Pros In Game Now | ${BRAND}`,
        description: 'See which professional League of Legends players are in a live game right now.',
        og: 'live',
    },
    '/ghosts': {
        title: `Ghost Players | ${BRAND}`,
        description: 'Ghost players on Prosbase.',
        og: 'default',
    },
    '/search': {
        title: `Search | ${BRAND}`,
        description: 'Search professional League of Legends players, teams and leagues.',
        og: 'default',
    },
    '/create-profile': {
        title: `Create Profile | ${BRAND}`,
        description: 'Create your Prosbase profile.',
        og: 'default',
    },
    '/privacy-policy': {
        title: `Privacy Policy | ${BRAND}`,
        description: 'Prosbase privacy policy.',
        og: 'default',
    },
    '/terms-of-service': {
        title: `Terms of Service | ${BRAND}`,
        description: 'Prosbase terms of service.',
        og: 'default',
    },
    '/cookies': {
        title: `Cookie Policy | ${BRAND}`,
        description: 'Prosbase cookie policy.',
        og: 'default',
    },
}

export function staticMeta(siteUrl: string, path: string): RouteMeta | null {
    const entry = STATIC_ROUTES[path]
    if (!entry) return null
    return {
        title: entry.title,
        description: entry.description,
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, entry.og),
        ogType: 'website',
    }
}

export function defaultMeta(siteUrl: string, path: string): RouteMeta {
    return {
        title: `${BRAND} — Pro Player Stats`,
        description: 'Live pro builds, leaderboards and stats for League of Legends pro players.',
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'default'),
        ogType: 'website',
        noindex: true,
    }
}

export function playerMeta(
    siteUrl: string,
    path: string,
    p: { rosterName: string | null; realName: string | null; teamName: string | null; role: string | null },
): RouteMeta {
    const name = p.rosterName || p.realName || 'Player'
    const team = p.teamName ? ` for ${p.teamName}` : ''
    const role = p.role ? ` ${p.role}` : ''
    return {
        title: `${name} — Pro Builds & Stats | ${BRAND}`,
        description: `Live pro builds, runes, match history and stats for${role} player ${name}${team}.`,
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'player'),
        ogType: 'profile',
    }
}

export function teamMeta(
    siteUrl: string,
    path: string,
    t: { name: string; shortName: string | null },
): RouteMeta {
    return {
        title: `${t.name} — Roster & Pro Builds | ${BRAND}`,
        description: `${t.name} roster, players and live pro builds on Prosbase.`,
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'team'),
        ogType: 'website',
    }
}

export function leagueMeta(siteUrl: string, path: string, l: { name: string }): RouteMeta {
    return {
        title: `${l.name} — Teams & Players | ${BRAND}`,
        description: `${l.name} teams, players and pro builds on Prosbase.`,
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'league'),
        ogType: 'website',
    }
}

export function championMeta(
    siteUrl: string,
    path: string,
    c: { name: string; title: string | null },
): RouteMeta {
    return {
        title: `${c.name} Pro Builds — Items, Runes & Skill Order | ${BRAND}`,
        description: `How pros build ${c.name}${c.title ? `, ${c.title}` : ''}: items, runes, summoner spells and skill order.`,
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'champion'),
        ogType: 'website',
    }
}

export type PlayerTab = 'stats' | 'probuilds' | 'pentakills' | 'records' | 'live'

export function playerTabMeta(
    siteUrl: string,
    path: string,
    tab: PlayerTab,
    p: { name: string; hasSummoners: boolean; hasPentakills: boolean },
): RouteMeta {
    const base = {
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'player'),
        ogType: 'profile' as const,
    }
    switch (tab) {
        case 'stats':
            return {
                title: `${p.name} Stats — Champion Stats by Tournament | ${BRAND}`,
                description: `${p.name}'s esports statistics: per-champion KDA, CS, damage, gold and kill participation by tournament.`,
                ...base,
                noindex: undefined,
            }
        case 'probuilds':
            return {
                title: `${p.name} Probuilds — Items, Runes & Skill Order | ${BRAND}`,
                description: `How ${p.name} builds: pro item paths, runes, summoner spells and skill order.`,
                ...base,
                noindex: p.hasSummoners ? undefined : true,
            }
        case 'records':
            return {
                title: `${p.name} Records & Peak Rank | ${BRAND}`,
                description: `${p.name}'s peak rank, records and ranked stats on Prosbase.`,
                ...base,
                noindex: p.hasSummoners ? undefined : true,
            }
        case 'pentakills':
            return {
                title: `${p.name} Pentakills | ${BRAND}`,
                description: `${p.name}'s pentakill highlights on Prosbase.`,
                ...base,
                noindex: p.hasPentakills ? undefined : true,
            }
        case 'live':
            return {
                title: `${p.name} Live Game | ${BRAND}`,
                description: `Is ${p.name} in a live game right now? Live match details on Prosbase.`,
                ...base,
                noindex: true,
            }
    }
}
