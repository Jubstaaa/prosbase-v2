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
} from '@prosbase/shared/esports'

import type {
    RawEventDetailsResponse,
    RawEventTeam,
    RawGame,
    RawLeague,
    RawMedia,
    RawScheduleEvent,
    RawScheduleResponse,
    RawStandingsResponse,
    RawTournamentsResponse,
} from './raw-schemas.ts'

import { leagueRank, TRACKED_LEAGUES, trackedLeague } from './leagues.ts'

const LANGUAGE_NAMES = new Intl.DisplayNames(['en'], { type: 'language' })
const PROVIDER_LABEL: Record<string, string> = {
    afreecatv: 'SOOP',
    twitch: 'Twitch',
    youtube: 'YouTube',
}

export function buildSchedule(
    payloads: (null | RawScheduleResponse)[],
    now = new Date(),
    leagueList: RawLeague[] = []
): EsportsSchedule {
    const tracked = new Set(TRACKED_LEAGUES.map(league => league.slug))
    const images = new Map(
        leagueList.map(league => [league.slug, toHttps(league.image)])
    )
    const byMatch = new Map<string, EsportsEvent>()
    for (const payload of payloads) {
        for (const event of eventsOf(payload)) {
            if (!tracked.has(event.league.slug)) continue
            const image =
                event.league.image ?? images.get(event.league.slug) ?? null
            byMatch.set(event.matchId, {
                ...event,
                league: { ...event.league, image },
            })
        }
    }

    const events = [...byMatch.values()]
    const leagues = new Map(
        events.map(event => [event.league.slug, event.league])
    )
    const byStart = (a: EsportsEvent, b: EsportsEvent) =>
        a.startTime.localeCompare(b.startTime)
    return {
        leagues: [...leagues.values()].sort(
            (a, b) => leagueRank(a.slug) - leagueRank(b.slug)
        ),
        live: events
            .filter(event => event.state === 'inProgress')
            .sort(byStart),
        recent: events
            .filter(event => event.state === 'completed')
            .sort((a, b) => byStart(b, a)),
        upcoming: events
            .filter(event => event.state === 'unstarted')
            .sort(byStart),
        updatedAt: now.toISOString(),
    }
}

export function normalizeEvent(raw: RawScheduleEvent): EsportsEvent | null {
    const matchId = raw.match?.id
    if (raw.type !== 'match' || !matchId || !raw.startTime) return null
    return {
        bestOf: raw.match?.strategy?.count ?? 1,
        blockName: raw.blockName ?? null,
        league: normalizeLeague(raw.league),
        matchId,
        startTime: raw.startTime,
        state: toMatchState(raw.state),
        streams: normalizeMedia(raw.streams, 'live'),
        teams: (raw.match?.teams ?? []).map(normalizeEventTeam),
    }
}

export function normalizeMatch(
    payload: RawEventDetailsResponse,
    scheduled: EsportsEvent | null,
    now = new Date()
): EsportsMatch | null {
    const event = payload.data?.event
    const match = event?.match
    if (!event?.id || !match) return null

    const games = (match.games ?? [])
        .flatMap(game => (game.id ? [normalizeGame(game, game.id)] : []))
        .sort((a, b) => a.number - b.number)

    const teams = (match.teams ?? []).map(raw =>
        normalizeMatchTeam(raw, scheduled)
    )
    const bestOf = match.strategy?.count ?? scheduled?.bestOf ?? 1

    return {
        bestOf,
        games,
        league: normalizeLeague(event.league),
        matchId: event.id,
        state: resolveMatchState(scheduled, games, teams, bestOf),
        teams,
        ...scheduleFields(scheduled, event),
        tournamentId: event.tournament?.id ?? null,
        updatedAt: now.toISOString(),
    }
}

export function normalizeMedia(
    list: RawMedia[] | undefined,
    kind: 'live' | 'vod'
): EsportsMedia[] {
    const seen = new Set<string>()
    const media: EsportsMedia[] = []

    for (const row of list ?? []) {
        const provider = (row.provider ?? '').toLowerCase()
        const locale = row.locale ?? ''
        const language = mediaLanguage(locale)
        const url = row.parameter
            ? mediaUrl(provider, row.parameter, kind)
            : null
        const key = `${provider}:${language}`
        if (!url || seen.has(key)) continue
        seen.add(key)
        media.push({
            label: PROVIDER_LABEL[provider] ?? provider,
            language,
            languageName: (language && LANGUAGE_NAMES.of(language)) || language,
            locale,
            provider,
            url,
        })
    }
    return media
}

export function normalizeStandings(
    payload: RawStandingsResponse,
    tournamentId: string
): EsportsStandings {
    const stages = payload.data?.standings?.[0]?.stages ?? []
    return {
        stages: stages.map(stage => ({
            name: stage.name ?? '',
            sections: (stage.sections ?? []).map(section => ({
                matches: (section.matches ?? []).flatMap(match =>
                    match.id
                        ? [
                              {
                                  id: match.id,
                                  state: toMatchState(match.state),
                                  teams: (match.teams ?? []).map(
                                      normalizeEventTeam
                                  ),
                              },
                          ]
                        : []
                ),
                name: section.name ?? stage.name ?? '',
                rankings: (section.rankings ?? []).flatMap(row =>
                    (row.teams ?? []).map(team => {
                        const normalized = normalizeEventTeam(team)
                        return {
                            ordinal: row.ordinal ?? 0,
                            record: normalized.record,
                            team: normalizeTeamRef(team),
                        }
                    })
                ),
            })),
            slug: stage.slug ?? '',
        })),
        tournamentId,
    }
}

export function normalizeTournaments(
    payload: RawTournamentsResponse,
    leagueSlug: string
): EsportsLeagueTournaments | null {
    const league = trackedLeague(leagueSlug)
    if (!league) return null
    const tournaments = (payload.data?.leagues?.[0]?.tournaments ?? [])
        .flatMap(tournament =>
            tournament.id &&
            tournament.slug &&
            tournament.startDate &&
            tournament.endDate
                ? [
                      {
                          endDate: tournament.endDate,
                          id: tournament.id,
                          label: tournamentLabel(tournament.slug, league.name),
                          slug: tournament.slug,
                          startDate: tournament.startDate,
                      },
                  ]
                : []
        )
        .sort((a, b) => b.startDate.localeCompare(a.startDate))
    return {
        league: { image: null, name: league.name, slug: league.slug },
        prosbaseSlugs: league.prosbaseSlugs,
        tournaments,
    }
}

function eventsOf(payload: null | RawScheduleResponse) {
    return (payload?.data?.schedule?.events ?? [])
        .map(normalizeEvent)
        .filter((event): event is EsportsEvent => event !== null)
}

function inferMatchState(
    games: EsportsGame[],
    teams: EsportsEventTeam[],
    bestOf: number
): EsportsMatchState {
    if (games.some(game => game.state === 'inProgress')) return 'inProgress'
    if (teams.some(team => team.gameWins > bestOf / 2)) return 'completed'
    return 'unstarted'
}

function mediaLanguage(locale: string) {
    try {
        return new Intl.Locale(locale).language
    } catch {
        return locale
    }
}

function mediaUrl(provider: string, parameter: string, kind: 'live' | 'vod') {
    if (/^https?:\/\//.test(parameter)) return parameter
    if (provider === 'youtube')
        return `https://www.youtube.com/watch?v=${parameter}`
    if (provider === 'twitch') {
        return kind === 'vod' || /^\d{6,}$/.test(parameter)
            ? `https://www.twitch.tv/videos/${parameter}`
            : `https://www.twitch.tv/${parameter}`
    }
    if (provider === 'afreecatv')
        return `https://play.sooplive.co.kr/${parameter}`
    return null
}

function normalizeEventTeam(raw: RawEventTeam): EsportsEventTeam {
    const outcome = raw.result?.outcome
    const record = raw.record
    return {
        ...normalizeTeamRef(raw),
        gameWins: raw.result?.gameWins ?? 0,
        outcome: outcome === 'win' || outcome === 'loss' ? outcome : null,
        record:
            record &&
            typeof record.wins === 'number' &&
            typeof record.losses === 'number'
                ? { losses: record.losses, wins: record.wins }
                : null,
    }
}

function normalizeGame(game: RawGame, id: string): EsportsGame {
    return {
        blueTeamId: game.teams?.find(team => team.side === 'blue')?.id ?? null,
        id,
        number: game.number ?? 0,
        redTeamId: game.teams?.find(team => team.side === 'red')?.id ?? null,
        snapshot: null,
        state: toMatchState(game.state),
        vods: normalizeMedia(game.vods, 'vod'),
    }
}

function normalizeLeague(raw: RawLeague | undefined): EsportsLeagueRef {
    const slug = raw?.slug ?? ''
    return {
        image: toHttps(raw?.image),
        name: trackedLeague(slug)?.name ?? raw?.name ?? slug,
        slug,
    }
}

function normalizeMatchTeam(raw: RawEventTeam, scheduled: EsportsEvent | null) {
    const fromSchedule = scheduled?.teams.find(team => team.code === raw.code)
    return {
        ...normalizeEventTeam(raw),
        outcome: fromSchedule?.outcome ?? null,
        record: fromSchedule?.record ?? null,
    }
}

function normalizeTeamRef(raw: RawEventTeam): EsportsTeamRef {
    const code = raw.code || raw.name || 'TBD'
    return {
        code,
        id: raw.id ?? null,
        image: toHttps(raw.image),
        name: raw.name || code,
        prosbaseSlug: null,
    }
}

function resolveMatchState(
    scheduled: EsportsEvent | null,
    games: EsportsGame[],
    teams: EsportsEventTeam[],
    bestOf: number
) {
    return scheduled?.state === 'completed' || scheduled?.state === 'inProgress'
        ? scheduled.state
        : inferMatchState(games, teams, bestOf)
}

function scheduleFields(
    scheduled: EsportsEvent | null,
    event: NonNullable<NonNullable<RawEventDetailsResponse['data']>['event']>
) {
    return {
        blockName: event.blockName ?? scheduled?.blockName ?? null,
        startTime: scheduled?.startTime ?? null,
        streams: scheduled?.streams.length
            ? scheduled.streams
            : normalizeMedia(event.streams, 'live'),
    }
}

function toHttps(url: null | string | undefined) {
    if (!url) return null
    return url.replace(/^http:\/\//i, 'https://')
}

function toMatchState(value: string | undefined): EsportsMatchState {
    return value === 'inProgress' || value === 'completed' ? value : 'unstarted'
}

function tournamentLabel(slug: string, leagueName: string) {
    const leagueNames = new Map(
        TRACKED_LEAGUES.map(league => [league.name.toLowerCase(), league.name])
    )
    return (
        slug
            .split('_')
            .filter(Boolean)
            .map(
                part =>
                    leagueNames.get(part) ??
                    part.charAt(0).toUpperCase() + part.slice(1)
            )
            .join(' ') || leagueName
    )
}
