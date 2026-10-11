// Esports worker: polls the lolesports feeds and publishes normalized data to Redis for
// the API. It runs as its own process so this unofficial, traffic-independent polling
// stays apart from the Riot API workers, and it needs no database.
import {
    ESPORTS_KEYS,
    TRACKED_LEAGUES,
    TRACKED_LEAGUE_IDS,
    buildSchedule,
    fetchEventDetails,
    fetchLive,
    fetchSchedule,
    fetchTournaments,
    loadGameSnapshot,
    normalizeTournaments,
} from '@prosbase/lolesports'
import type { EsportsLeagueTournaments, EsportsSchedule } from '@prosbase/types'
import type { LiveGameRef } from '@prosbase/lolesports'
import { redis } from './redis.ts'

const SCHEDULE_INTERVAL_MS = 60_000
const LIVE_INTERVAL_MS = 10_000
const CATALOG_INTERVAL_MS = 6 * 60 * 60_000

// TTLs outlive several missed runs on purpose: a failed poll keeps serving the last good
// data instead of overwriting it with nothing, and only a long outage lets it expire.
const SCHEDULE_TTL_S = 60 * 60
const LIVE_GAMES_TTL_S = 5 * 60
const LIVE_SNAPSHOT_TTL_S = 3 * 60
const CATALOG_TTL_S = 7 * 24 * 60 * 60

async function writeJson(key: string, value: unknown, ttlSeconds: number) {
    await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds)
}

async function readJson<T>(key: string): Promise<T | null> {
    const raw = await redis.get(key)
    return raw ? JSON.parse(raw) as T : null
}

async function findLiveGames(schedule: EsportsSchedule): Promise<LiveGameRef[]> {
    const refs = await Promise.all(schedule.live.map(async (event) => {
        const details = await fetchEventDetails(event.matchId)
        if (details.status !== 'ok') return []
        const match = details.data.data?.event?.match
        const teamCodes = Object.fromEntries((match?.teams ?? []).filter((team) => team.id && team.code).map((team) => [team.id!, team.code!]))
        return (match?.games ?? [])
            .filter((game) => game.id && game.state === 'inProgress')
            .map((game) => ({ gameId: game.id!, matchId: event.matchId, teamCodes }))
    }))
    return refs.flat()
}

async function pollSchedule() {
    const [first, live] = await Promise.all([fetchSchedule(TRACKED_LEAGUE_IDS), fetchLive()])
    if (first.status !== 'ok') {
        console.warn(`[Esports:Schedule] schedule unavailable (${first.status === 'error' ? first.reason : first.status}), keeping last good data`)
        return
    }

    const newerToken = first.data.data?.schedule?.pages?.newer
    const newer = newerToken ? await fetchSchedule(TRACKED_LEAGUE_IDS, newerToken) : null
    const schedule = buildSchedule([
        first.data,
        newer?.status === 'ok' ? newer.data : null,
        live.status === 'ok' ? live.data : null,
    ])
    await writeJson(ESPORTS_KEYS.schedule, schedule, SCHEDULE_TTL_S)

    const liveGames = await findLiveGames(schedule)
    await writeJson(ESPORTS_KEYS.liveGames, liveGames, LIVE_GAMES_TTL_S)
    console.log(`[Esports:Schedule] ${schedule.live.length} live, ${schedule.upcoming.length} upcoming, ${schedule.recent.length} recent, ${liveGames.length} live games`)
}

async function pollLiveGames() {
    const liveGames = await readJson<LiveGameRef[]>(ESPORTS_KEYS.liveGames) ?? []
    await Promise.all(liveGames.map(async (ref) => {
        const result = await loadGameSnapshot(ref.gameId, new Map(Object.entries(ref.teamCodes)))
        if (result.status === 'ok') {
            await writeJson(ESPORTS_KEYS.liveSnapshot(ref.gameId), result.snapshot, LIVE_SNAPSHOT_TTL_S)
        } else if (result.status === 'error') {
            console.warn(`[Esports:Live] game ${ref.gameId}: ${result.reason}`)
        }
    }))
}

async function pollCatalog() {
    const results = await Promise.all(TRACKED_LEAGUES.map(async (league) => {
        const res = await fetchTournaments(league.id)
        return res.status === 'ok' ? normalizeTournaments(res.data, league.slug) : null
    }))
    const catalog = results.filter((entry): entry is EsportsLeagueTournaments => entry !== null && entry.tournaments.length > 0)
    if (catalog.length < TRACKED_LEAGUES.length / 2) {
        console.warn(`[Esports:Catalog] only ${catalog.length}/${TRACKED_LEAGUES.length} leagues answered, keeping last good data`)
        return
    }
    await writeJson(ESPORTS_KEYS.catalog, catalog, CATALOG_TTL_S)
    console.log(`[Esports:Catalog] ${catalog.length} leagues`)
}

function startLoop(name: string, intervalMs: number, run: () => Promise<void>) {
    let running = false
    const tick = async () => {
        if (running) return
        running = true
        try {
            await run()
        } catch (err) {
            console.error(`[Esports:${name}] failed`, err)
        } finally {
            running = false
        }
    }
    void tick()
    return setInterval(tick, intervalMs)
}

const timers = [
    startLoop('Schedule', SCHEDULE_INTERVAL_MS, pollSchedule),
    startLoop('Live', LIVE_INTERVAL_MS, pollLiveGames),
    startLoop('Catalog', CATALOG_INTERVAL_MS, pollCatalog),
]
console.log('Prosbase esports worker started')

process.on('SIGTERM', () => {
    timers.forEach(clearInterval)
    redis.disconnect()
    process.exit(0)
})
