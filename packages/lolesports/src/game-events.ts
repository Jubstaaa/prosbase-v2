import { z } from 'zod'
import type { EsportsEventPlayer, EsportsGameEvent } from '@prosbase/shared'
import { stripTeamCode } from './live-frame.ts'
import type { RawWindow, RawWindowFrame, RawWindowTeam } from './raw-schemas.ts'

const SIDES = ['blue', 'red'] as const
type Side = (typeof SIDES)[number]

// The game's own multikill windows: 10 seconds between kills, 30 before a pentakill.
const MULTIKILL_GAP_MS = 10_000
const PENTAKILL_GAP_MS = 30_000
// Before minions spawn every champion can briefly read as dead.
const ACE_EARLIEST_MS = 60_000

const playerTrackSchema = z.object({
    kills: z.number(),
    deaths: z.number(),
    streak: z.number(),
    lastKillMs: z.number().nullable(),
})
type PlayerTrack = z.infer<typeof playerTrackSchema>

const teamTrackSchema = z.object({
    towers: z.number(),
    inhibitors: z.number(),
    barons: z.number(),
    dragons: z.number(),
    isAced: z.boolean(),
})
type TeamTrack = z.infer<typeof teamTrackSchema>

// The cursor is stored in Redis between polls, so it is read back through this schema.
export const gameEventCursorSchema = z.object({
    startedAt: z.string(),
    frameAt: z.string(),
    frameState: z.string().nullable(),
    pausedMs: z.number(),
    nextId: z.number(),
    totalKills: z.number(),
    players: z.record(z.string(), playerTrackSchema),
    teams: z.object({ blue: teamTrackSchema, red: teamTrackSchema }),
})
export type GameEventCursor = z.infer<typeof gameEventCursorSchema>

interface RosterEntry extends EsportsEventPlayer {
    side: Side
}

const other = (side: Side): Side => (side === 'blue' ? 'red' : 'blue')
const teamOf = (frame: RawWindowFrame, side: Side) => (side === 'blue' ? frame.blueTeam : frame.redTeam)

function teamTrack(team: RawWindowTeam | undefined): TeamTrack {
    return {
        towers: team?.towers ?? 0,
        inhibitors: team?.inhibitors ?? 0,
        barons: team?.barons ?? 0,
        dragons: team?.dragons?.length ?? 0,
        isAced: false,
    }
}

function readRoster(window: RawWindow, teamCodes: Map<string, string>) {
    const roster = new Map<number, RosterEntry>()
    for (const side of SIDES) {
        const meta = side === 'blue' ? window.gameMetadata?.blueTeamMetadata : window.gameMetadata?.redTeamMetadata
        for (const player of meta?.participantMetadata ?? []) {
            const name = stripTeamCode(player.summonerName ?? `Player ${player.participantId}`, teamCodes.get(meta?.esportsTeamId ?? ''))
            roster.set(player.participantId ?? 0, { name, champion: player.championId ?? '', side })
        }
    }
    return roster
}

// The counts at a game's first frame, which later frames are compared against.
export function startGameEvents(startedAt: string, frame: RawWindowFrame): GameEventCursor {
    const players: Record<string, PlayerTrack> = {}
    for (const side of SIDES) {
        for (const p of teamOf(frame, side)?.participants ?? []) {
            players[p.participantId ?? 0] = { kills: p.kills ?? 0, deaths: p.deaths ?? 0, streak: 0, lastKillMs: null }
        }
    }
    const totalKills = (frame.blueTeam?.totalKills ?? 0) + (frame.redTeam?.totalKills ?? 0)
    return {
        startedAt,
        frameAt: frame.rfc460Timestamp ?? startedAt,
        frameState: frame.gameState ?? null,
        pausedMs: 0,
        nextId: 1,
        totalKills,
        players,
        teams: { blue: teamTrack(frame.blueTeam), red: teamTrack(frame.redTeam) },
    }
}

function diffFrame(cursor: GameEventCursor, frame: RawWindowFrame, roster: Map<number, RosterEntry>, gameMs: number) {
    const events: Omit<EsportsGameEvent, 'id' | 'gameSeconds'>[] = []
    const killers: Record<Side, EsportsEventPlayer[]> = { blue: [], red: [] }
    const victims: Record<Side, EsportsEventPlayer[]> = { blue: [], red: [] }
    const multikills: Omit<EsportsGameEvent, 'id' | 'gameSeconds'>[] = []
    let newKills = 0

    for (const side of SIDES) {
        for (const p of teamOf(frame, side)?.participants ?? []) {
            const id = p.participantId ?? 0
            const entry = roster.get(id)
            const player = { name: entry?.name ?? `Player ${id}`, champion: entry?.champion ?? '' }
            const track = (cursor.players[id] ??= { kills: p.kills ?? 0, deaths: p.deaths ?? 0, streak: 0, lastKillMs: null })
            const killDelta = (p.kills ?? 0) - track.kills
            const deathDelta = (p.deaths ?? 0) - track.deaths

            if (killDelta > 0) {
                killers[side].push(player)
                newKills += killDelta
                for (let i = 0; i < killDelta; i++) {
                    const gap = track.streak >= 4 ? PENTAKILL_GAP_MS : MULTIKILL_GAP_MS
                    track.streak = track.lastKillMs !== null && gameMs - track.lastKillMs <= gap ? track.streak + 1 : 1
                    track.lastKillMs = gameMs
                }
                if (track.streak >= 2 && track.streak <= 5)
                    multikills.push({ type: 'multikill', side, killers: [player], multikill: track.streak })
            }
            if (deathDelta > 0) victims[side].push(player)
            track.kills = p.kills ?? 0
            track.deaths = p.deaths ?? 0
        }
    }

    for (const side of SIDES) {
        if (killers[side].length === 0) continue
        events.push({
            type: 'kill',
            side,
            killers: killers[side],
            victims: victims[other(side)],
            isFirstBlood: cursor.totalKills === 0 || undefined,
        })
    }
    cursor.totalKills += newKills
    events.push(...multikills)

    for (const side of SIDES) {
        const participants = teamOf(frame, side)?.participants ?? []
        const isAced = gameMs > ACE_EARLIEST_MS && participants.length === 5 && participants.every((p) => (p.currentHealth ?? 0) <= 0)
        if (isAced && !cursor.teams[side].isAced) events.push({ type: 'ace', side: other(side) })
        cursor.teams[side].isAced = isAced
    }

    for (const side of SIDES) {
        const team = teamOf(frame, side)
        const track = cursor.teams[side]
        for (let i = track.towers; i < (team?.towers ?? 0); i++) events.push({ type: 'tower', side })
        for (let i = track.inhibitors; i < (team?.inhibitors ?? 0); i++) events.push({ type: 'inhibitor', side })
        for (const dragon of (team?.dragons ?? []).slice(track.dragons)) events.push({ type: 'dragon', side, dragon })
        for (let i = track.barons; i < (team?.barons ?? 0); i++) events.push({ type: 'baron', side })
        cursor.teams[side] = { ...teamTrack(team), isAced: track.isAced }
    }
    return events
}

// Frames newer than the cursor, turned into events. Pauses are taken out of the game clock
// so a timestamp reads like the in-game timer.
export function advanceGameEvents(previous: GameEventCursor, window: RawWindow, teamCodes: Map<string, string>) {
    const cursor = structuredClone(previous)
    const roster = readRoster(window, teamCodes)
    const events: EsportsGameEvent[] = []
    const frames = (window.frames ?? [])
        .filter((frame) => frame.rfc460Timestamp && frame.rfc460Timestamp > cursor.frameAt)
        .sort((a, b) => a.rfc460Timestamp!.localeCompare(b.rfc460Timestamp!))

    for (const frame of frames) {
        const at = frame.rfc460Timestamp!
        if (cursor.frameState === 'paused') cursor.pausedMs += Date.parse(at) - Date.parse(cursor.frameAt)
        const gameMs = Date.parse(at) - Date.parse(cursor.startedAt) - cursor.pausedMs
        for (const event of diffFrame(cursor, frame, roster, gameMs)) {
            events.push({ ...event, id: cursor.nextId++, gameSeconds: Math.max(0, Math.round(gameMs / 1000)) })
        }
        cursor.frameAt = at
        cursor.frameState = frame.gameState ?? null
    }
    return { cursor, events }
}
