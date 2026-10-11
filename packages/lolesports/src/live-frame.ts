import type { EsportsFrameState, EsportsGameSnapshot, EsportsGoldPoint, EsportsPlayerLine, EsportsSide } from '@prosbase/types'
import { fetchDetails, fetchWindow } from './endpoints.ts'
import type { RawDetails, RawDetailsParticipant, RawTeamMetadata, RawWindow, RawWindowTeam } from './raw.types.ts'

// The feed publishes about a minute behind the broadcast and refuses windows that end in
// its last ~20 seconds, so 90 seconds back is the newest window it reliably serves. A
// finished game answers the same request with its final frames.
export const LIVE_LAG_SECONDS = 90
// The feed does not always mark a game's last frame "finished": some end on "in_game". A
// frame that has not advanced for this long is the final one regardless of its label.
export const FEED_SETTLED_MS = 10 * 60_000
const TIMELINE_CONCURRENCY = 6
const ROLE_ORDER = ['top', 'jungle', 'mid', 'bottom', 'support']

export type SnapshotResult =
    | { status: 'ok', snapshot: EsportsGameSnapshot }
    | { status: 'empty' }
    | { status: 'error', reason: string }

export function isSettledFrame(frameState: string | null | undefined, frameTime: string | number | null | undefined, now = Date.now()) {
    if (frameState === 'finished') return true
    if (!frameTime) return false
    return now - new Date(frameTime).getTime() > FEED_SETTLED_MS
}

// The feed only accepts timestamps on a 10 second boundary.
export function roundedIso(ms: number) {
    const date = new Date(ms)
    date.setUTCMilliseconds(0)
    date.setUTCSeconds(date.getUTCSeconds() - (date.getUTCSeconds() % 10))
    return date.toISOString()
}

// Summoner names carry the team code, with a space ("T1 Faker") or without one in the
// LPL ("BLGBin").
export function stripTeamCode(summonerName: string, teamCode: string | undefined) {
    const name = summonerName.trim()
    if (teamCode && name.toLowerCase().startsWith(teamCode.toLowerCase()) && name.length > teamCode.length) {
        return name.slice(teamCode.length).trim()
    }
    const space = name.indexOf(' ')
    return space > 0 ? name.slice(space + 1).trim() : name
}

function toFrameState(value: string | undefined): EsportsFrameState | null {
    return value === 'in_game' || value === 'paused' || value === 'finished' ? value : null
}

function roleRank(role: string) {
    const index = ROLE_ORDER.indexOf(role)
    return index === -1 ? ROLE_ORDER.length : index
}

function buildSide(
    meta: RawTeamMetadata | undefined,
    frameTeam: RawWindowTeam | undefined,
    details: Map<number, RawDetailsParticipant>,
    teamCodes: Map<string, string>,
): EsportsSide {
    const teamId = meta?.esportsTeamId ?? ''
    const liveById = new Map((frameTeam?.participants ?? []).map((p) => [p.participantId ?? 0, p]))

    const players: EsportsPlayerLine[] = (meta?.participantMetadata ?? []).map((m) => {
        const id = m.participantId ?? 0
        const live = liveById.get(id)
        const detail = details.get(id)
        const summonerName = m.summonerName ?? `Player ${id}`
        return {
            participantId: id,
            esportsPlayerId: m.esportsPlayerId ?? null,
            summonerName,
            name: stripTeamCode(summonerName, teamCodes.get(teamId)),
            champion: m.championId ?? '',
            role: m.role ?? '',
            level: live?.level ?? detail?.level ?? 1,
            kills: live?.kills ?? detail?.kills ?? 0,
            deaths: live?.deaths ?? detail?.deaths ?? 0,
            assists: live?.assists ?? detail?.assists ?? 0,
            cs: live?.creepScore ?? detail?.creepScore ?? 0,
            gold: live?.totalGold ?? detail?.totalGoldEarned ?? 0,
            hp: live?.currentHealth ?? 0,
            maxHp: live?.maxHealth ?? 0,
            items: (detail?.items ?? []).filter((item) => item > 0),
            killParticipation: detail?.killParticipation ?? null,
            damageShare: detail?.championDamageShare ?? null,
            wardsPlaced: detail?.wardsPlaced ?? null,
            prosbaseSlug: null,
            photo: null,
        }
    })
    players.sort((a, b) => roleRank(a.role) - roleRank(b.role) || a.participantId - b.participantId)

    return {
        teamId,
        gold: frameTeam?.totalGold ?? 0,
        kills: frameTeam?.totalKills ?? 0,
        towers: frameTeam?.towers ?? 0,
        inhibitors: frameTeam?.inhibitors ?? 0,
        barons: frameTeam?.barons ?? 0,
        dragons: frameTeam?.dragons ?? [],
        players,
    }
}

export function buildSnapshot(
    window: RawWindow,
    details: RawDetails | null,
    teamCodes: Map<string, string>,
    hasStats = true,
): EsportsGameSnapshot | null {
    const meta = window.gameMetadata
    if (!meta?.blueTeamMetadata || !meta.redTeamMetadata) return null

    const frame = hasStats ? window.frames?.at(-1) : undefined
    const detailMap = new Map<number, RawDetailsParticipant>()
    for (const participant of details?.frames?.at(-1)?.participants ?? []) {
        detailMap.set(participant.participantId ?? 0, participant)
    }

    return {
        hasStats: hasStats && !!frame,
        frameState: toFrameState(frame?.gameState),
        frameTime: frame?.rfc460Timestamp ?? null,
        patch: meta.patchVersion ?? null,
        blue: buildSide(meta.blueTeamMetadata, frame?.blueTeam, detailMap, teamCodes),
        red: buildSide(meta.redTeamMetadata, frame?.redTeam, detailMap, teamCodes),
    }
}

// Newest frame of a running game, or the final frame of a finished one. When the league
// has live stats switched off the lineup still comes from the game's first window.
export async function loadGameSnapshot(gameId: string, teamCodes: Map<string, string>, now = Date.now()): Promise<SnapshotResult> {
    const window = await fetchWindow(gameId, roundedIso(now - LIVE_LAG_SECONDS * 1000))

    if (window.status === 'disabled') {
        const first = await fetchWindow(gameId)
        if (first.status !== 'ok') return first.status === 'error' ? first : { status: 'empty' }
        const lineup = buildSnapshot(first.data, null, teamCodes, false)
        return lineup ? { status: 'ok', snapshot: lineup } : { status: 'empty' }
    }
    if (window.status !== 'ok') return window

    const stamp = window.data.frames?.at(-1)?.rfc460Timestamp
    const details = stamp ? await fetchDetails(gameId, roundedIso(new Date(stamp).getTime())) : null
    const snapshot = buildSnapshot(window.data, details?.status === 'ok' ? details.data : null, teamCodes)
    return snapshot ? { status: 'ok', snapshot } : { status: 'empty' }
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
    const results: R[] = new Array(items.length)
    let next = 0
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (next < items.length) {
            const index = next++
            results[index] = await fn(items[index]!)
        }
    }))
    return results
}

function goldAt(window: RawWindow | null) {
    const frame = window?.frames?.at(-1)
    if (!frame?.rfc460Timestamp) return null
    return {
        at: new Date(frame.rfc460Timestamp).getTime(),
        blue: frame.blueTeam?.totalGold ?? 0,
        red: frame.redTeam?.totalGold ?? 0,
        state: frame.gameState,
    }
}

export interface GoldTimeline {
    points: EsportsGoldPoint[]
    complete: boolean
}

// One sample per minute of a finished game. Null while the feed is still moving, and
// `complete` is false when any minute failed to load, so a curve with holes is never
// cached as if it were final.
export async function loadGoldTimeline(gameId: string, now = Date.now()): Promise<GoldTimeline | null> {
    const [first, last] = await Promise.all([
        fetchWindow(gameId),
        fetchWindow(gameId, roundedIso(now - LIVE_LAG_SECONDS * 1000)),
    ])
    const start = goldAt(first.status === 'ok' ? first.data : null)
    const end = goldAt(last.status === 'ok' ? last.data : null)
    if (!start || !end || !isSettledFrame(end.state, end.at, now)) return null

    const duration = (end.at - start.at) / 60_000
    const minutes = Math.floor(duration)
    const samples = await mapLimit(Array.from({ length: Math.max(0, minutes) }, (_, i) => i + 1), TIMELINE_CONCURRENCY, async (minute) => {
        const res = await fetchWindow(gameId, roundedIso(start.at + minute * 60_000))
        const gold = goldAt(res.status === 'ok' ? res.data : null)
        return gold ? { minute, blue: gold.blue, red: gold.red } : null
    })

    const loaded = samples.filter((point): point is EsportsGoldPoint => point !== null)
    return {
        points: [
            { minute: 0, blue: start.blue, red: start.red },
            ...loaded,
            { minute: Math.round(duration * 10) / 10, blue: end.blue, red: end.red },
        ],
        complete: loaded.length === samples.length,
    }
}
