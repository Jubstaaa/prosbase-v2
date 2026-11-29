import {
    type EsportsFrameState,
    type EsportsGameSnapshot,
    type EsportsGoldPoint,
    type EsportsPlayerLine,
    type EsportsSide,
    FEED_SETTLED_MS,
} from '@prosbase/shared/esports'
import { mapAsync } from 'es-toolkit'

import type { FeedResult } from './client.ts'
import type { GoldTimeline } from './keys.ts'
import type {
    RawDetails,
    RawDetailsParticipant,
    RawTeamMetadata,
    RawWindow,
    RawWindowParticipant,
    RawWindowTeam,
} from './raw-schemas.ts'
import type { WinSide } from './win-model.ts'

import { fetchDetails, fetchWindow } from './endpoints.ts'

type RawParticipantMetadata = NonNullable<
    RawTeamMetadata['participantMetadata']
>[number]

const LIVE_LAG_SECONDS = 90
const TIMELINE_CONCURRENCY = 6
const ROLE_ORDER = ['top', 'jungle', 'mid', 'bottom', 'support']

export type SnapshotResult =
    | { reason: string; status: 'error' }
    | {
          snapshot: EsportsGameSnapshot
          status: 'ok'
          window?: RawWindow | undefined
      }
    | { status: 'empty' }

export function isSettledFrame(
    frameState: null | string | undefined,
    frameTime: null | number | string | undefined,
    now = Date.now()
): boolean {
    if (frameState === 'finished') return true
    if (!frameTime) return false
    return now - new Date(frameTime).getTime() > FEED_SETTLED_MS
}

export function roundedIso(ms: number): string {
    const date = new Date(ms)
    date.setUTCMilliseconds(0)
    date.setUTCSeconds(date.getUTCSeconds() - (date.getUTCSeconds() % 10))
    return date.toISOString()
}

const DELAY_REJECTION =
    /less than (\d+) sec old[\s\S]*current time: (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)/
const DELAY_MARGIN_SECONDS = 20

export interface GameRecord {
    blueTeamId: string
    blueWon: boolean
    durationMin: number
    frames: RecordedFrame[]
    patch: null | string
    redTeamId: string
    startedAt: string
}

export interface RecordedFrame {
    blue: WinSide
    minute: number
    red: WinSide
}

export function buildSnapshot(
    window: RawWindow,
    details: null | RawDetails,
    teamCodes: Map<string, string>,
    hasStats = true
): EsportsGameSnapshot | null {
    const meta = window.gameMetadata
    if (!meta?.blueTeamMetadata || !meta.redTeamMetadata) return null

    const frame = hasStats ? window.frames?.at(-1) : undefined
    const detailMap = indexDetails(details)

    return {
        blue: buildSide(
            meta.blueTeamMetadata,
            frame?.blueTeam,
            detailMap,
            teamCodes
        ),
        frameState: toFrameState(frame?.gameState),
        frameTime: frame?.rfc460Timestamp ?? null,
        hasStats: hasStats && !!frame,
        patch: meta.patchVersion ?? null,
        red: buildSide(
            meta.redTeamMetadata,
            frame?.redTeam,
            detailMap,
            teamCodes
        ),
    }
}

export async function fetchLatestWindow(
    gameId: string,
    now = Date.now()
): Promise<FeedResult<RawWindow>> {
    const window = await fetchWindow(
        gameId,
        roundedIso(now - LIVE_LAG_SECONDS * 1000)
    )
    const rejection =
        window.status === 'error' ? DELAY_REJECTION.exec(window.reason) : null
    if (!rejection) return window
    const feedNow = new Date(`${rejection[2]}Z`).getTime()
    return fetchWindow(
        gameId,
        roundedIso(
            feedNow - (Number(rejection[1]) + DELAY_MARGIN_SECONDS) * 1000
        )
    )
}

export function inferBlueWon(blue: WinSide, red: WinSide): boolean {
    return blue.inhibitors * 3 + blue.towers > red.inhibitors * 3 + red.towers
}

export async function loadGameRecord(
    gameId: string,
    now = Date.now()
): Promise<GameRecord | null> {
    const [first, last] = await Promise.all([
        fetchWindow(gameId),
        fetchLatestWindow(gameId, now),
    ])
    if (first.status !== 'ok' || last.status !== 'ok') return null
    const bounds = recordBounds(first.data, last.data, now)
    if (!bounds) return null
    const { blueTeamId, end, endAt, meta, redTeamId, start } = bounds

    const startMs = new Date(start).getTime()
    const durationMin = (new Date(endAt).getTime() - startMs) / 60_000
    const minutes = Array.from(
        { length: Math.max(0, Math.floor(durationMin)) },
        (_, i) => i + 1
    )
    const frames = await mapAsync(
        minutes,
        async minute => {
            const res = await fetchWindow(
                gameId,
                roundedIso(startMs + minute * 60_000)
            )
            const frame =
                res.status === 'ok' ? res.data.frames?.at(-1) : undefined
            return frame
                ? {
                      blue: sideTotals(frame.blueTeam),
                      minute,
                      red: sideTotals(frame.redTeam),
                  }
                : null
        },
        { concurrency: TIMELINE_CONCURRENCY }
    )
    if (frames.includes(null)) return null

    const blueEnd = sideTotals(end.blueTeam)
    const redEnd = sideTotals(end.redTeam)
    return {
        blueTeamId,
        blueWon: inferBlueWon(blueEnd, redEnd),
        durationMin: Math.round(durationMin * 10) / 10,
        frames: frames as RecordedFrame[],
        patch: meta.patchVersion ?? null,
        redTeamId,
        startedAt: start,
    }
}

export async function loadGameSnapshot(
    gameId: string,
    teamCodes: Map<string, string>,
    now = Date.now()
): Promise<SnapshotResult> {
    const window = await fetchLatestWindow(gameId, now)

    if (window.status === 'disabled') {
        const first = await fetchWindow(gameId)
        if (first.status !== 'ok')
            return first.status === 'error' ? first : { status: 'empty' }
        const lineup = buildSnapshot(first.data, null, teamCodes, false)
        return lineup ? { snapshot: lineup, status: 'ok' } : { status: 'empty' }
    }
    if (window.status !== 'ok') return window

    const stamp = window.data.frames?.at(-1)?.rfc460Timestamp
    const details = stamp
        ? await fetchDetails(gameId, roundedIso(new Date(stamp).getTime()))
        : null
    const snapshot = buildSnapshot(
        window.data,
        details?.status === 'ok' ? details.data : null,
        teamCodes
    )
    return snapshot
        ? { snapshot, status: 'ok', window: window.data }
        : { status: 'empty' }
}

export async function loadGoldTimeline(
    gameId: string,
    now = Date.now()
): Promise<GoldTimeline | null> {
    const [first, last] = await Promise.all([
        fetchWindow(gameId),
        fetchLatestWindow(gameId, now),
    ])
    const start = goldAt(first.status === 'ok' ? first.data : null)
    const end = goldAt(last.status === 'ok' ? last.data : null)
    if (!start || !end || !isSettledFrame(end.state, end.at, now)) return null

    const duration = (end.at - start.at) / 60_000
    const minutes = Math.floor(duration)
    const samples = await mapAsync(
        Array.from({ length: Math.max(0, minutes) }, (_, i) => i + 1),
        async minute => {
            const res = await fetchWindow(
                gameId,
                roundedIso(start.at + minute * 60_000)
            )
            const gold = goldAt(res.status === 'ok' ? res.data : null)
            return gold ? { blue: gold.blue, minute, red: gold.red } : null
        },
        { concurrency: TIMELINE_CONCURRENCY }
    )

    const loaded = samples.filter(
        (point): point is EsportsGoldPoint => point !== null
    )
    return {
        complete: loaded.length === samples.length,
        points: [
            { blue: start.blue, minute: 0, red: start.red },
            ...loaded,
            {
                blue: end.blue,
                minute: Math.round(duration * 10) / 10,
                red: end.red,
            },
        ],
    }
}

export function stripTeamCode(
    summonerName: string,
    teamCode: string | undefined
): string {
    const name = summonerName.trim()
    if (
        teamCode &&
        name.toLowerCase().startsWith(teamCode.toLowerCase()) &&
        name.length > teamCode.length
    ) {
        return name.slice(teamCode.length).trim()
    }
    const space = name.indexOf(' ')
    return space > 0 ? name.slice(space + 1).trim() : name
}

function buildPlayerLine(
    m: RawParticipantMetadata,
    live: RawWindowParticipant | undefined,
    detail: RawDetailsParticipant | undefined,
    teamCode: string | undefined
): EsportsPlayerLine {
    const id = m.participantId ?? 0
    const summonerName = m.summonerName ?? `Player ${id}`
    return {
        ...liveStats(live, detail),
        ...detailOnlyStats(detail),
        champion: m.championId ?? '',
        esportsPlayerId: m.esportsPlayerId ?? null,
        name: stripTeamCode(summonerName, teamCode),
        participantId: id,
        photo: null,
        prosbaseSlug: null,
        role: m.role ?? '',
        summonerName,
    }
}

function buildSide(
    meta: RawTeamMetadata | undefined,
    frameTeam: RawWindowTeam | undefined,
    details: Map<number, RawDetailsParticipant>,
    teamCodes: Map<string, string>
): EsportsSide {
    const teamId = meta?.esportsTeamId ?? ''
    const liveById = new Map(
        (frameTeam?.participants ?? []).map(p => [p.participantId ?? 0, p])
    )

    const players = (meta?.participantMetadata ?? []).map(m => {
        const id = m.participantId ?? 0
        return buildPlayerLine(
            m,
            liveById.get(id),
            details.get(id),
            teamCodes.get(teamId)
        )
    })
    players.sort(
        (a, b) =>
            roleRank(a.role) - roleRank(b.role) ||
            a.participantId - b.participantId
    )

    return {
        ...sideTotals(frameTeam),
        players,
        teamId,
    }
}

function detailOnlyStats(detail: RawDetailsParticipant | undefined) {
    return {
        damageShare: detail?.championDamageShare ?? null,
        items: (detail?.items ?? []).filter(item => item > 0),
        killParticipation: detail?.killParticipation ?? null,
        wardsPlaced: detail?.wardsPlaced ?? null,
    }
}

function goldAt(window: null | RawWindow) {
    const frame = window?.frames?.at(-1)
    if (!frame?.rfc460Timestamp) return null
    return {
        at: new Date(frame.rfc460Timestamp).getTime(),
        blue: frame.blueTeam?.totalGold ?? 0,
        red: frame.redTeam?.totalGold ?? 0,
        state: frame.gameState,
    }
}

function indexDetails(details: null | RawDetails) {
    const detailMap = new Map<number, RawDetailsParticipant>()
    for (const participant of details?.frames?.at(-1)?.participants ?? []) {
        detailMap.set(participant.participantId ?? 0, participant)
    }
    return detailMap
}

function recordBounds(first: RawWindow, last: RawWindow, now: number) {
    const start = first.frames?.[0]?.rfc460Timestamp
    const end = last.frames?.at(-1)
    const meta = last.gameMetadata
    const endAt = end?.rfc460Timestamp
    const blueTeamId = meta?.blueTeamMetadata?.esportsTeamId
    const redTeamId = meta?.redTeamMetadata?.esportsTeamId
    if (!start || !end || !endAt || !blueTeamId || !redTeamId) return null
    if (!isSettledFrame(end.gameState, endAt, now)) return null
    return { blueTeamId, end, endAt, meta, redTeamId, start }
}

const pickStat = (
    live: number | undefined,
    detail: number | undefined,
    fallback: number
) => live ?? detail ?? fallback

function liveStats(
    live: RawWindowParticipant | undefined,
    detail: RawDetailsParticipant | undefined
) {
    const l: Partial<RawWindowParticipant> = live ?? {}
    const d: Partial<RawDetailsParticipant> = detail ?? {}
    return {
        assists: pickStat(l.assists, d.assists, 0),
        cs: pickStat(l.creepScore, d.creepScore, 0),
        deaths: pickStat(l.deaths, d.deaths, 0),
        gold: pickStat(l.totalGold, d.totalGoldEarned, 0),
        hp: pickStat(l.currentHealth, undefined, 0),
        kills: pickStat(l.kills, d.kills, 0),
        level: pickStat(l.level, d.level, 1),
        maxHp: pickStat(l.maxHealth, undefined, 0),
    }
}

function roleRank(role: string) {
    const index = ROLE_ORDER.indexOf(role)
    return index === -1 ? ROLE_ORDER.length : index
}

function sideTotals(team: RawWindowTeam | undefined): WinSide {
    return {
        barons: team?.barons ?? 0,
        dragons: team?.dragons ?? [],
        gold: team?.totalGold ?? 0,
        inhibitors: team?.inhibitors ?? 0,
        kills: team?.totalKills ?? 0,
        towers: team?.towers ?? 0,
    }
}

function toFrameState(value: string | undefined): EsportsFrameState | null {
    return value === 'in_game' || value === 'paused' || value === 'finished'
        ? value
        : null
}
