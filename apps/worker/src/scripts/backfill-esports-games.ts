// One-off: records a sample of finished series since SINCE into esports_games, then trains
// the first win-probability model. Afterwards the esports worker keeps both up to date.
// Usage: bun run apps/worker/src/scripts/backfill-esports-games.ts [seriesLimit] [parallelSeries]
import { TRACKED_LEAGUES, fetchSchedule, normalizeEvent } from '@prosbase/lolesports'
import type { EsportsEvent } from '@prosbase/shared'
import { recordSeries, retrainWinModel } from '../live-esports/esports-recorder.ts'

const SINCE = '2025-01-01'
const SERIES_LIMIT = Number(process.argv[2] ?? 300)
// Each series already fetches its minutes six at a time, so a handful of series in
// parallel keeps the unofficial feed well clear of rate limits.
const PARALLEL_SERIES = Number(process.argv[3] ?? 6)
const LEAGUES = new Set([
    'worlds',
    'msi',
    'first_stand',
    'lck',
    'lpl',
    'lec',
    'lcs',
    'lcp',
    'cblol-brazil',
    'turkiye-sampiyonluk-ligi',
    'vcs',
    'emea_masters',
])
const leagueIds = TRACKED_LEAGUES.filter((league) => LEAGUES.has(league.slug)).map((league) => league.id)

const events: EsportsEvent[] = []
let pageToken: string | undefined
for (let page = 0; page < 80; page++) {
    const res = await fetchSchedule(leagueIds, pageToken)
    if (res.status !== 'ok') break
    const raw = res.data.data?.schedule?.events ?? []
    for (const item of raw) {
        const event = normalizeEvent(item)
        if (event?.state === 'completed' && event.startTime >= SINCE) events.push(event)
    }
    pageToken = res.data.data?.schedule?.pages?.older ?? undefined
    if (!pageToken || (raw[0]?.startTime ?? '') < SINCE) break
    await Bun.sleep(500)
}

// Even spread across the period instead of only the newest series.
const step = Math.max(1, Math.floor(events.length / SERIES_LIMIT))
const sample = events.filter((_, index) => index % step === 0).slice(0, SERIES_LIMIT)
console.log(`[Backfill] ${events.length} finished series since ${SINCE}, recording ${sample.length}`)

let games = 0
let done = 0
let next = 0
await Promise.all(
    Array.from({ length: PARALLEL_SERIES }, async () => {
        while (next < sample.length) {
            const event = sample[next++]!
            const outcome = await recordSeries(event).catch((error: unknown) => {
                console.warn(`[Backfill] series ${event.matchId} failed:`, error instanceof Error ? error.message : error)
                return null
            })
            if (outcome?.status === 'recorded') games += outcome.games
            if (++done % 20 === 0) console.log(`[Backfill] ${done}/${sample.length} series, ${games} games`)
        }
    }),
)
console.log(`[Backfill] recorded ${games} games`)

await retrainWinModel({ force: true })
process.exit(0)
