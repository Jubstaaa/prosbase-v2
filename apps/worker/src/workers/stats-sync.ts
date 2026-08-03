import { db, scoreboardPlayers } from '@prosbase/db'
import { sql } from 'drizzle-orm'

const WIKI_BASE = 'https://lol.fandom.com'
const USER_AGENT = 'prosbase/1.0 (esports stats sync)'
const PAGE_LIMIT = 1000
const REQUEST_DELAY = 1500
const OVERLAP_MS = 3 * 24 * 60 * 60 * 1000

const FIELDS = [
    'SP.UniqueLine=UniqueLine',
    'P._pageID=PlayerId',
    'SP.Link=Link',
    'SP.Champion=Champion',
    'SP.Role=Role',
    'SP.Kills=Kills',
    'SP.Deaths=Deaths',
    'SP.Assists=Assists',
    'SP.Gold=Gold',
    'SP.CS=CS',
    'SP.DamageToChampions=DamageToChampions',
    'SP.VisionScore=VisionScore',
    'SP.TeamKills=TeamKills',
    'SP.TeamGold=TeamGold',
    'SP.PlayerWin=PlayerWin',
    'SP.Team=Team',
    'SP.OverviewPage=OverviewPage',
    'SG.Tournament=Tournament',
    'SG.Gamelength_Number=GameLength',
    'SG.DateTime_UTC=PlayedAt',
].join(',')

function sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms))
}

function toNumber(value: any): number {
    const n = Number(value)
    return Number.isFinite(n) ? n : 0
}

function parsePlayedAt(value: any): Date | null {
    if (!value) return null
    const iso = String(value).replace(' ', 'T') + 'Z'
    const date = new Date(iso)
    return Number.isNaN(date.getTime()) ? null : date
}

async function cargoPage(where: string, offset: number): Promise<any[]> {
    const params = new URLSearchParams({
        tables: 'ScoreboardPlayers=SP,ScoreboardGames=SG,Players=P',
        join_on: 'SP.GameId=SG.GameId,SP.Link=P.OverviewPage',
        fields: FIELDS,
        order_by: 'SG.DateTime_UTC',
        format: 'json',
        limit: String(PAGE_LIMIT),
        offset: String(offset),
    })
    if (where) params.set('where', where)
    const url = `${WIKI_BASE}/wiki/Special:CargoExport?${params}`

    for (let attempt = 0; attempt < 5; attempt++) {
        try {
            const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'follow' })
            if (res.status === 429) {
                const delay = Math.min(30000 * Math.pow(2, attempt), 300000)
                console.warn(`[stats-sync] 429 rate limited, backing off ${Math.round(delay / 1000)}s`)
                await sleep(delay)
                continue
            }
            if (!res.ok) {
                console.error(`[stats-sync] HTTP ${res.status} (attempt ${attempt + 1}/5)`)
                await sleep(10000)
                continue
            }
            const text = await res.text()
            if (!text || text.trim() === '') return []
            return JSON.parse(text)
        } catch (err: any) {
            console.error(`[stats-sync] Fetch error (attempt ${attempt + 1}/5): ${err?.message}`)
            await sleep(Math.min(5000 * Math.pow(2, attempt), 60000))
        }
    }
    console.error('[stats-sync] Failed after 5 attempts')
    return []
}

function toCargoTimestamp(date: Date): string {
    return date.toISOString().slice(0, 19).replace('T', ' ')
}

// An unbounded query over ScoreboardPlayers+ScoreboardGames+Players makes Cargo
// answer 503 ("Backend fetch failed") after ~16s, so this must always produce a
// bounded window once any row exists. It previously returned null whenever the
// earliest stored row was after 2014 — meaning "history isn't backfilled, pull
// everything" — which permanently wedged the sync: the unbounded pull could never
// succeed, so no new rows ever landed either.
export function computeSyncSince(newest: Date | string | null | undefined): string | null {
    if (!newest) return null
    const newestMs = new Date(newest).getTime()
    if (!Number.isFinite(newestMs)) return null
    return toCargoTimestamp(new Date(newestMs - OVERLAP_MS))
}

async function resolveSince(): Promise<string | null> {
    const [row] = await db
        .select({ max: sql<string | null>`max(${scoreboardPlayers.playedAt})` })
        .from(scoreboardPlayers)
    return computeSyncSince(row?.max)
}

export async function runStatsSync(sinceOverride?: string, untilOverride?: string) {
    const since = sinceOverride ?? await resolveSince()
    let where = ''
    if (since) where = `SG.DateTime_UTC >= '${since}'`
    if (untilOverride) where += (where ? ' AND ' : '') + `SG.DateTime_UTC < '${untilOverride}'`
    console.log(`[stats-sync] Fetching scoreboard rows ${where || '(all history)'}...`)

    let offset = 0
    let total = 0

    while (true) {
        await sleep(REQUEST_DELAY)
        const batch = await cargoPage(where, offset)
        if (batch.length === 0) break

        const values = batch
            .filter((r) => r.PlayerId && r.UniqueLine)
            .map((r) => ({
                uniqueLine: String(r.UniqueLine),
                playerId: Number(r.PlayerId),
                playerLink: String(r.Link ?? ''),
                champion: String(r.Champion ?? ''),
                role: r.Role ? String(r.Role) : null,
                kills: toNumber(r.Kills),
                deaths: toNumber(r.Deaths),
                assists: toNumber(r.Assists),
                gold: toNumber(r.Gold),
                cs: toNumber(r.CS),
                damageToChampions: toNumber(r.DamageToChampions),
                visionScore: toNumber(r.VisionScore),
                teamKills: toNumber(r.TeamKills),
                teamGold: toNumber(r.TeamGold),
                win: String(r.PlayerWin ?? '').toLowerCase() === 'yes',
                team: r.Team ? String(r.Team) : null,
                overviewPage: String(r.OverviewPage ?? ''),
                tournament: r.Tournament ? String(r.Tournament) : null,
                gameLengthMin: r.GameLength != null ? toNumber(r.GameLength) : null,
                playedAt: parsePlayedAt(r.PlayedAt),
            }))

        if (values.length > 0) {
            // Scoreboard rows are immutable historical facts; skip existing.
            await db.insert(scoreboardPlayers).values(values).onConflictDoNothing({ target: scoreboardPlayers.uniqueLine })
            total += values.length
        }

        console.log(`[stats-sync] processed ${total} rows (offset ${offset})`)
        if (batch.length < PAGE_LIMIT) break
        offset += PAGE_LIMIT
    }

    console.log(`[stats-sync] Done. Upserted up to ${total} rows.`)
}

let statsSyncRunning = false

export function startStatsSyncLoop() {
    const run = async (reason: string) => {
        if (statsSyncRunning) {
            console.log(`[stats-sync] Skip ${reason}, already running`)
            return
        }
        statsSyncRunning = true
        console.log(`[stats-sync] Triggered: ${reason}`)
        try {
            await runStatsSync()
        } catch (err: any) {
            console.error('[stats-sync] Sync failed')
            console.error(err?.stack || err?.message || err)
        } finally {
            statsSyncRunning = false
        }
    }

    setTimeout(() => void run('startup'), 90_000)
    setInterval(() => void run('6h interval'), 6 * 60 * 60 * 1000)
}
