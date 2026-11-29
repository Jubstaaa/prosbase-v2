import type { JsonLdNode, RouteMeta } from '@prosbase/shared/api'

import { BRAND, breadcrumbNode, canonicalUrl, ogImageUrl } from './common.ts'

export type PlayerTab =
    'live' | 'pentakills' | 'probuilds' | 'records' | 'stats'

export function playerMeta(
    siteUrl: string,
    path: string,
    p: {
        realName: null | string
        role: null | string
        rosterName: null | string
        teamName: null | string
    }
): RouteMeta {
    const name = p.rosterName || p.realName || 'Player'
    const team = p.teamName ? ` for ${p.teamName}` : ''
    const role = p.role ? ` ${p.role}` : ''
    const roleSentence = p.role
        ? `${name} is a professional League of Legends ${p.role.toLowerCase()} player${team}.`
        : `${name} is a professional League of Legends player${team}.`

    const person: JsonLdNode = {
        '@type': 'Person',
        'jobTitle': 'Professional League of Legends Player',
        name,
        'url': canonicalUrl(siteUrl, path),
    }
    if (p.realName && p.rosterName && p.realName !== p.rosterName)
        person.alternateName = p.realName
    if (p.teamName)
        person.memberOf = { '@type': 'SportsTeam', 'name': p.teamName }

    return {
        canonical: canonicalUrl(siteUrl, path),
        description: `Live pro builds, runes, match history and stats for${role} player ${name}${team}.`,
        h1: `${name} — Pro Builds and Stats`,
        intro: `${roleSentence} View ${name}'s recent item builds, runes, skill orders, match history, solo queue rank and career statistics on Prosbase.`,
        jsonLd: [
            person,
            breadcrumbNode(siteUrl, [
                { name: 'Pro Players', path: '/pros' },
                { name, path },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'player'),
        ogType: 'profile',
        title: `${name} — Pro Builds & Stats | ${BRAND}`,
    }
}

export function playerTabMeta(
    siteUrl: string,
    path: string,
    tab: PlayerTab,
    p: { hasPentakills: boolean; hasSummoners: boolean; name: string }
): RouteMeta {
    const playerPath = path.replace(/\/[^/]+$/, '')
    const base = {
        canonical: canonicalUrl(siteUrl, path),
        jsonLd: [
            breadcrumbNode(siteUrl, [
                { name: 'Pro Players', path: '/pros' },
                { name: p.name, path: playerPath },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'player'),
        ogType: 'profile' as const,
    }

    switch (tab) {
        case 'live':
            return {
                description: `Is ${p.name} in a live game right now? Live match details on Prosbase.`,
                title: `${p.name} Live Game | ${BRAND}`,
                ...base,
                h1: `${p.name} Live Game`,
                intro: `Live match details for ${p.name}, including team compositions, runes and the build they are running.`,
                noindex: true,
            }
        case 'pentakills':
            return {
                description: `${p.name}'s pentakill highlights on Prosbase.`,
                title: `${p.name} Pentakills | ${BRAND}`,
                ...base,
                h1: `${p.name} Pentakills`,
                intro: `Pentakill highlight clips from ${p.name}, with the champion, patch and match each one happened in.`,
                noindex: p.hasPentakills ? undefined : true,
            }
        case 'probuilds':
            return {
                description: `How ${p.name} builds: pro item paths, runes, summoner spells and skill order.`,
                title: `${p.name} Probuilds — Items, Runes & Skill Order | ${BRAND}`,
                ...base,
                h1: `${p.name} Probuilds — Items, Runes and Skill Order`,
                intro: `How ${p.name} builds in solo queue: item paths, rune setups, summoner spells and skill order from their most recent games.`,
                noindex: p.hasSummoners ? undefined : true,
            }
        case 'records':
            return {
                description: `${p.name}'s peak rank, records and ranked stats on Prosbase.`,
                title: `${p.name} Records & Peak Rank | ${BRAND}`,
                ...base,
                h1: `${p.name} Records and Peak Rank`,
                intro: `${p.name}'s peak solo queue rank, personal records and ranked statistics tracked on Prosbase.`,
                noindex: p.hasSummoners ? undefined : true,
            }
        case 'stats':
            return {
                description: `${p.name}'s esports statistics: per-champion KDA, CS, damage, gold and kill participation by tournament.`,
                title: `${p.name} Stats — Champion Stats by Tournament | ${BRAND}`,
                ...base,
                h1: `${p.name} Stats — Champion Stats by Tournament`,
                intro: `${p.name}'s professional statistics broken down by tournament and champion: KDA, creep score, damage, gold and kill participation.`,
            }
    }
}
