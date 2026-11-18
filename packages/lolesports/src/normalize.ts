import type {
    EsportsEvent,
    EsportsEventTeam,
    EsportsGame,
    EsportsLeagueRef,
    EsportsLeagueTournaments,
    EsportsMatch,
    EsportsMatchState,
    EsportsMedia,
    EsportsSchedule,
    EsportsStandings,
    EsportsTeamRef,
} from '@prosbase/types'
import { TRACKED_LEAGUES, leagueRank, trackedLeague } from './leagues.ts'
import type {
    RawEventDetailsResponse,
    RawEventTeam,
    RawLeague,
    RawMedia,
    RawScheduleEvent,
    RawScheduleResponse,
    RawStandingsResponse,
    RawTournamentsResponse,
} from './raw.types.ts'

const MEDIA_LIMIT = 4
const LOCALE_RANK: Record<string, number> = { 'en-US': 0, 'en-GB': 1, 'tr-TR': 2 }
const LOCALE_LABEL: Record<string, string> = { 'en-US': 'English', 'en-GB': 'English', 'tr-TR': 'Türkçe' }
const PROVIDER_LABEL: Record<string, string> = { youtube: 'YouTube', twitch: 'Twitch', afreecatv: 'SOOP' }

export function toHttps(url: string | null | undefined) {
    if (!url) return null
    return url.replace(/^http:\/\//i, 'https://')
}

export function toMatchState(value: string | undefined): EsportsMatchState {
    return value === 'inProgress' || value === 'completed' ? value : 'unstarted'
}

function mediaUrl(provider: string, parameter: string, kind: 'live' | 'vod') {
    if (/^https?:\/\//.test(parameter)) return parameter
    if (provider === 'youtube') return `https://www.youtube.com/watch?v=${parameter}`
    if (provider === 'twitch') {
        return kind === 'vod' || /^\d{6,}$/.test(parameter)
            ? `https://www.twitch.tv/videos/${parameter}`
            : `https://www.twitch.tv/${parameter}`
    }
    if (provider === 'afreecatv') return `https://play.sooplive.co.kr/${parameter}`
    return null
}

// One link per provider and language, English first, then Turkish, then whatever the
// broadcast has; a match can list dozens of co-streams otherwise.
export function normalizeMedia(list: RawMedia[] | undefined, kind: 'live' | 'vod'): EsportsMedia[] {
    const seen = new Set<string>()
    const media: EsportsMedia[] = []
    const sorted = [...(list ?? [])].sort((a, b) => (LOCALE_RANK[a.locale ?? ''] ?? 9) - (LOCALE_RANK[b.locale ?? ''] ?? 9))

    for (const row of sorted) {
        const provider = (row.provider ?? '').toLowerCase()
        const locale = row.locale ?? ''
        const url = row.parameter ? mediaUrl(provider, row.parameter, kind) : null
        const key = `${provider}:${LOCALE_LABEL[locale] ?? locale}`
        if (!url || seen.has(key)) continue
        seen.add(key)
        media.push({
            provider,
            locale,
            url,
            label: `${PROVIDER_LABEL[provider] ?? provider} · ${LOCALE_LABEL[locale] ?? locale}`,
        })
        if (media.length >= MEDIA_LIMIT) break
    }
    return media
}

export function normalizeLeague(raw: RawLeague | undefined): EsportsLeagueRef {
    const slug = raw?.slug ?? ''
    return {
        slug,
        name: trackedLeague(slug)?.name ?? raw?.name ?? slug,
        image: toHttps(raw?.image),
    }
}

export function normalizeTeamRef(raw: RawEventTeam): EsportsTeamRef {
    const code = raw.code || raw.name || 'TBD'
    return {
        id: raw.id ?? null,
        name: raw.name || code,
        code,
        image: toHttps(raw.image),
        prosbaseSlug: null,
    }
}

export function normalizeEventTeam(raw: RawEventTeam): EsportsEventTeam {
    const outcome = raw.result?.outcome
    const record = raw.record
    return {
        ...normalizeTeamRef(raw),
        gameWins: raw.result?.gameWins ?? 0,
        outcome: outcome === 'win' || outcome === 'loss' ? outcome : null,
        record: record && typeof record.wins === 'number' && typeof record.losses === 'number'
            ? { wins: record.wins, losses: record.losses }
            : null,
    }
}

export function normalizeEvent(raw: RawScheduleEvent): EsportsEvent | null {
    const matchId = raw.match?.id
    if (raw.type !== 'match' || !matchId || !raw.startTime) return null
    return {
        matchId,
        startTime: raw.startTime,
        state: toMatchState(raw.state),
        blockName: raw.blockName ?? null,
        league: normalizeLeague(raw.league),
        bestOf: raw.match?.strategy?.count ?? 1,
        teams: (raw.match?.teams ?? []).map(normalizeEventTeam),
        streams: normalizeMedia(raw.streams, 'live'),
    }
}

function eventsOf(payload: RawScheduleResponse | null) {
    return (payload?.data?.schedule?.events ?? [])
        .map(normalizeEvent)
        .filter((event): event is EsportsEvent => event !== null)
}

// Later payloads win: getLive is passed last because its state and streams are fresher
// than the schedule pages, which can still call a running match "unstarted".
// getSchedule sends leagues without an image; getLeagues has them.
export function buildSchedule(payloads: (RawScheduleResponse | null)[], now = new Date(), leagueList: RawLeague[] = []): EsportsSchedule {
    const tracked = new Set(TRACKED_LEAGUES.map((league) => league.slug))
    const images = new Map(leagueList.map((league) => [league.slug, toHttps(league.image)]))
    const byMatch = new Map<string, EsportsEvent>()
    for (const payload of payloads) {
        for (const event of eventsOf(payload)) {
            if (!tracked.has(event.league.slug)) continue
            const image = event.league.image ?? images.get(event.league.slug) ?? null
            byMatch.set(event.matchId, { ...event, league: { ...event.league, image } })
        }
    }

    const events = [...byMatch.values()]
    const leagues = new Map(events.map((event) => [event.league.slug, event.league]))
    const byStart = (a: EsportsEvent, b: EsportsEvent) => a.startTime.localeCompare(b.startTime)
    return {
        leagues: [...leagues.values()].sort((a, b) => leagueRank(a.slug) - leagueRank(b.slug)),
        live: events.filter((event) => event.state === 'inProgress').sort(byStart),
        upcoming: events.filter((event) => event.state === 'unstarted').sort(byStart),
        recent: events.filter((event) => event.state === 'completed').sort((a, b) => byStart(b, a)),
        updatedAt: now.toISOString(),
    }
}

function inferMatchState(games: EsportsGame[], teams: EsportsEventTeam[], bestOf: number): EsportsMatchState {
    if (games.some((game) => game.state === 'inProgress')) return 'inProgress'
    if (teams.some((team) => team.gameWins > bestOf / 2)) return 'completed'
    return 'unstarted'
}

export function normalizeMatch(payload: RawEventDetailsResponse, scheduled: EsportsEvent | null, now = new Date()): EsportsMatch | null {
    const event = payload.data?.event
    const match = event?.match
    if (!event?.id || !match) return null

    const games: EsportsGame[] = (match.games ?? [])
        .filter((game) => game.id)
        .map((game) => ({
            id: game.id!,
            number: game.number ?? 0,
            state: toMatchState(game.state),
            blueTeamId: game.teams?.find((team) => team.side === 'blue')?.id ?? null,
            redTeamId: game.teams?.find((team) => team.side === 'red')?.id ?? null,
            vods: normalizeMedia(game.vods, 'vod'),
            snapshot: null,
        }))
        .sort((a, b) => a.number - b.number)

    // Event details carry no match state, start time or records, so the schedule entry
    // fills those in; without one the state is inferred from the games.
    // Schedule teams carry no id, so they are paired by code rather than by position.
    const teams = (match.teams ?? []).map((raw) => {
        const fromSchedule = scheduled?.teams.find((team) => team.code === raw.code)
        return { ...normalizeEventTeam(raw), outcome: fromSchedule?.outcome ?? null, record: fromSchedule?.record ?? null }
    })
    const bestOf = match.strategy?.count ?? scheduled?.bestOf ?? 1

    return {
        matchId: event.id,
        state: scheduled?.state === 'completed' || scheduled?.state === 'inProgress'
            ? scheduled.state
            : inferMatchState(games, teams, bestOf),
        startTime: scheduled?.startTime ?? null,
        blockName: event.blockName ?? scheduled?.blockName ?? null,
        league: normalizeLeague(event.league),
        tournamentId: event.tournament?.id ?? null,
        bestOf,
        teams,
        games,
        streams: scheduled?.streams.length ? scheduled.streams : normalizeMedia(event.streams, 'live'),
        updatedAt: now.toISOString(),
    }
}

export function normalizeStandings(payload: RawStandingsResponse, tournamentId: string): EsportsStandings {
    const stages = payload.data?.standings?.[0]?.stages ?? []
    return {
        tournamentId,
        stages: stages.map((stage) => ({
            name: stage.name ?? '',
            slug: stage.slug ?? '',
            sections: (stage.sections ?? []).map((section) => ({
                name: section.name ?? stage.name ?? '',
                rankings: (section.rankings ?? []).flatMap((row) =>
                    (row.teams ?? []).map((team) => {
                        const normalized = normalizeEventTeam(team)
                        return { ordinal: row.ordinal ?? 0, team: normalizeTeamRef(team), record: normalized.record }
                    }),
                ),
                matches: (section.matches ?? [])
                    .filter((match) => match.id)
                    .map((match) => ({
                        id: match.id!,
                        state: toMatchState(match.state),
                        teams: (match.teams ?? []).map(normalizeEventTeam),
                    })),
            })),
        })),
    }
}

function tournamentLabel(slug: string, leagueName: string) {
    const leagueNames = new Map(TRACKED_LEAGUES.map((league) => [league.name.toLowerCase(), league.name]))
    return slug
        .split('_')
        .filter(Boolean)
        .map((part) => leagueNames.get(part) ?? part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ')
        || leagueName
}

export function normalizeTournaments(payload: RawTournamentsResponse, leagueSlug: string): EsportsLeagueTournaments | null {
    const league = trackedLeague(leagueSlug)
    if (!league) return null
    const tournaments = (payload.data?.leagues?.[0]?.tournaments ?? [])
        .filter((tournament) => tournament.id && tournament.slug && tournament.startDate && tournament.endDate)
        .map((tournament) => ({
            id: tournament.id!,
            slug: tournament.slug!,
            label: tournamentLabel(tournament.slug!, league.name),
            startDate: tournament.startDate!,
            endDate: tournament.endDate!,
        }))
        .sort((a, b) => b.startDate.localeCompare(a.startDate))
    return {
        league: { slug: league.slug, name: league.name, image: null },
        prosbaseSlugs: league.prosbaseSlugs,
        tournaments,
    }
}
