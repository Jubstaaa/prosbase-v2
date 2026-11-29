import type {
    EsportsEventPlayer,
    EsportsGameEvent,
} from '@prosbase/shared/esports'

import { z } from 'zod'

import type {
    RawWindow,
    RawWindowFrame,
    RawWindowParticipant,
    RawWindowTeam,
} from './raw-schemas.ts'

import { stripTeamCode } from './live-frame.ts'

const SIDES = ['blue', 'red'] as const
type Side = (typeof SIDES)[number]

const MULTIKILL_GAP_MS = 10_000
const PENTAKILL_GAP_MS = 30_000

const ACE_EARLIEST_MS = 60_000

const playerTrackSchema = z.object({
    deaths: z.number(),
    kills: z.number(),
    lastKillMs: z.number().nullable(),
    streak: z.number(),
})
type PlayerTrack = z.infer<typeof playerTrackSchema>

const teamTrackSchema = z.object({
    barons: z.number(),
    dragons: z.number(),
    inhibitors: z.number(),
    isAced: z.boolean(),
    towers: z.number(),
})
type TeamTrack = z.infer<typeof teamTrackSchema>

export const gameEventCursorSchema = z.object({
    frameAt: z.string(),
    frameState: z.string().nullable(),
    nextId: z.number(),
    pausedMs: z.number(),
    players: z.record(z.string(), playerTrackSchema),
    startedAt: z.string(),
    teams: z.object({ blue: teamTrackSchema, red: teamTrackSchema }),
    totalKills: z.number(),
})
export type GameEventCursor = z.infer<typeof gameEventCursorSchema>

interface RosterEntry extends EsportsEventPlayer {
    side: Side
}

const other = (side: Side): Side => (side === 'blue' ? 'red' : 'blue')
const teamOf = (frame: RawWindowFrame, side: Side) =>
    side === 'blue' ? frame.blueTeam : frame.redTeam

type DraftEvent = Omit<EsportsGameEvent, 'gameSeconds' | 'id'>

interface KillTally {
    killers: Record<Side, EsportsEventPlayer[]>
    multikills: DraftEvent[]
    newKills: number
    victims: Record<Side, EsportsEventPlayer[]>
}

export function advanceGameEvents(
    previous: GameEventCursor,
    window: RawWindow,
    teamCodes: Map<string, string>
): { cursor: GameEventCursor; events: EsportsGameEvent[] } {
    const cursor = structuredClone(previous)
    const roster = readRoster(window, teamCodes)
    const events: EsportsGameEvent[] = []
    const frames = (window.frames ?? [])
        .flatMap(frame =>
            frame.rfc460Timestamp && frame.rfc460Timestamp > cursor.frameAt
                ? [{ at: frame.rfc460Timestamp, frame }]
                : []
        )
        .sort((a, b) => a.at.localeCompare(b.at))

    for (const { at, frame } of frames) {
        if (cursor.frameState === 'paused')
            cursor.pausedMs += Date.parse(at) - Date.parse(cursor.frameAt)
        const gameMs =
            Date.parse(at) - Date.parse(cursor.startedAt) - cursor.pausedMs
        for (const event of diffFrame(cursor, frame, roster, gameMs)) {
            events.push({
                ...event,
                gameSeconds: Math.max(0, Math.round(gameMs / 1000)),
                id: cursor.nextId++,
            })
        }
        cursor.frameAt = at
        cursor.frameState = frame.gameState ?? null
    }
    return { cursor, events }
}

export function startGameEvents(
    startedAt: string,
    frame: RawWindowFrame
): GameEventCursor {
    const players: Record<string, PlayerTrack> = {}
    for (const side of SIDES) {
        for (const p of teamOf(frame, side)?.participants ?? []) {
            players[p.participantId ?? 0] = {
                deaths: p.deaths ?? 0,
                kills: p.kills ?? 0,
                lastKillMs: null,
                streak: 0,
            }
        }
    }
    const totalKills =
        (frame.blueTeam?.totalKills ?? 0) + (frame.redTeam?.totalKills ?? 0)
    return {
        frameAt: frame.rfc460Timestamp ?? startedAt,
        frameState: frame.gameState ?? null,
        nextId: 1,
        pausedMs: 0,
        players,
        startedAt,
        teams: {
            blue: teamTrack(frame.blueTeam),
            red: teamTrack(frame.redTeam),
        },
        totalKills,
    }
}

function collectKillsAndDeaths(
    cursor: GameEventCursor,
    frame: RawWindowFrame,
    roster: Map<number, RosterEntry>,
    gameMs: number
): KillTally {
    const tally: KillTally = {
        killers: { blue: [], red: [] },
        multikills: [],
        newKills: 0,
        victims: { blue: [], red: [] },
    }
    for (const side of SIDES) {
        for (const p of teamOf(frame, side)?.participants ?? []) {
            const id = p.participantId ?? 0
            const entry = roster.get(id)
            const player = {
                champion: entry?.champion ?? '',
                name: entry?.name ?? `Player ${id}`,
            }
            tallyParticipant(tally, p, trackFor(cursor, p), {
                gameMs,
                player,
                side,
            })
        }
    }
    return tally
}

function detectAces(
    cursor: GameEventCursor,
    frame: RawWindowFrame,
    gameMs: number
): DraftEvent[] {
    const events: DraftEvent[] = []
    for (const side of SIDES) {
        const participants = teamOf(frame, side)?.participants ?? []
        const isAced =
            gameMs > ACE_EARLIEST_MS &&
            participants.length === 5 &&
            participants.every(p => (p.currentHealth ?? 0) <= 0)
        if (isAced && !cursor.teams[side].isAced)
            events.push({ side: other(side), type: 'ace' })
        cursor.teams[side].isAced = isAced
    }
    return events
}

function detectObjectives(
    cursor: GameEventCursor,
    frame: RawWindowFrame
): DraftEvent[] {
    const events: DraftEvent[] = []
    for (const side of SIDES) {
        const team = teamOf(frame, side)
        const track = cursor.teams[side]
        for (let i = track.towers; i < (team?.towers ?? 0); i++)
            events.push({ side, type: 'tower' })
        for (let i = track.inhibitors; i < (team?.inhibitors ?? 0); i++)
            events.push({ side, type: 'inhibitor' })
        for (const dragon of (team?.dragons ?? []).slice(track.dragons))
            events.push({ dragon, side, type: 'dragon' })
        for (let i = track.barons; i < (team?.barons ?? 0); i++)
            events.push({ side, type: 'baron' })
        cursor.teams[side] = { ...teamTrack(team), isAced: track.isAced }
    }
    return events
}

function diffFrame(
    cursor: GameEventCursor,
    frame: RawWindowFrame,
    roster: Map<number, RosterEntry>,
    gameMs: number
): DraftEvent[] {
    const tally = collectKillsAndDeaths(cursor, frame, roster, gameMs)
    const events = killEvents(cursor, tally)
    cursor.totalKills += tally.newKills
    events.push(
        ...tally.multikills,
        ...detectAces(cursor, frame, gameMs),
        ...detectObjectives(cursor, frame)
    )
    return events
}

function killEvents(cursor: GameEventCursor, tally: KillTally): DraftEvent[] {
    const events: DraftEvent[] = []
    for (const side of SIDES) {
        if (tally.killers[side].length === 0) continue
        events.push({
            isFirstBlood: cursor.totalKills === 0 || undefined,
            killers: tally.killers[side],
            side,
            type: 'kill',
            victims: tally.victims[other(side)],
        })
    }
    return events
}

function readRoster(window: RawWindow, teamCodes: Map<string, string>) {
    const roster = new Map<number, RosterEntry>()
    for (const side of SIDES) {
        const meta =
            side === 'blue'
                ? window.gameMetadata?.blueTeamMetadata
                : window.gameMetadata?.redTeamMetadata
        for (const player of meta?.participantMetadata ?? []) {
            const name = stripTeamCode(
                player.summonerName ?? `Player ${player.participantId}`,
                teamCodes.get(meta?.esportsTeamId ?? '')
            )
            roster.set(player.participantId ?? 0, {
                champion: player.championId ?? '',
                name,
                side,
            })
        }
    }
    return roster
}

function tallyParticipant(
    tally: KillTally,
    p: RawWindowParticipant,
    track: PlayerTrack,
    context: {
        gameMs: number
        player: { champion: string; name: string }
        side: Side
    }
) {
    const { gameMs, player, side } = context
    const killDelta = (p.kills ?? 0) - track.kills
    const deathDelta = (p.deaths ?? 0) - track.deaths

    if (killDelta > 0) {
        tally.killers[side].push(player)
        tally.newKills += killDelta
        const multikill = updateStreak(track, killDelta, gameMs)
        if (multikill)
            tally.multikills.push({
                killers: [player],
                multikill,
                side,
                type: 'multikill',
            })
    }
    if (deathDelta > 0) tally.victims[side].push(player)
    track.kills = p.kills ?? 0
    track.deaths = p.deaths ?? 0
}

function teamTrack(team: RawWindowTeam | undefined): TeamTrack {
    return {
        barons: team?.barons ?? 0,
        dragons: team?.dragons?.length ?? 0,
        inhibitors: team?.inhibitors ?? 0,
        isAced: false,
        towers: team?.towers ?? 0,
    }
}

function trackFor(cursor: GameEventCursor, p: RawWindowParticipant) {
    const id = p.participantId ?? 0
    let track = cursor.players[id]
    if (!track) {
        track = {
            deaths: p.deaths ?? 0,
            kills: p.kills ?? 0,
            lastKillMs: null,
            streak: 0,
        }
        cursor.players[id] = track
    }
    return track
}

function updateStreak(track: PlayerTrack, killDelta: number, gameMs: number) {
    for (let i = 0; i < killDelta; i++) {
        const gap = track.streak >= 4 ? PENTAKILL_GAP_MS : MULTIKILL_GAP_MS
        track.streak =
            track.lastKillMs !== null && gameMs - track.lastKillMs <= gap
                ? track.streak + 1
                : 1
        track.lastKillMs = gameMs
    }
    return track.streak >= 2 && track.streak <= 5 ? track.streak : undefined
}
