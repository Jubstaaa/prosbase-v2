import { Worker } from 'bullmq'
import { db, keepHigherPeak, summoners, summonerNameChangeLogs } from '@prosbase/db'
import { desc, inArray, sql } from 'drizzle-orm'
import { redis } from '../redis.ts'
import { getAccountByPuuid, getActiveRegion, getLeagueEntriesByPuuid, getSummonerByPuuid } from '@prosbase/riot-api'
import type { RiotLeagueEntry } from '@prosbase/types'

const RANK_BATCH_SIZE = 600
const IDENTITY_BATCH_SIZE = 60
const RIOT_PARALLEL = 30
const UPSERT_CHUNK = 200
const IDENTITY_MIN_AGE_MS = 3 * 60 * 60 * 1000
const IDENTITY_MAX_AGE_MS = 6 * 60 * 60 * 1000

function is404Error(error: unknown) {
    if (!(error instanceof Error)) return false
    return error.message.includes('404')
}

function findSoloQueue(entries: RiotLeagueEntry[]) {
    return entries.find((entry) => entry.queueType === 'RANKED_SOLO_5x5')
}

// Accounts that get checked in the same pass would otherwise come due together
// forever, and account-v1 is the tightest bucket on the key (1000:60 per regional
// group). A per-puuid offset gives every account its own phase inside the window,
// so the sweep stays spread out instead of arriving as one wave.
function identityMaxAge(puuid: string) {
    let hash = 0
    for (let index = 0; index < puuid.length; index++) {
        hash = (hash * 31 + puuid.charCodeAt(index)) % 1000003
    }

    return IDENTITY_MIN_AGE_MS + (hash % (IDENTITY_MAX_AGE_MS - IDENTITY_MIN_AGE_MS))
}

function upsertSummoners(rows: typeof summoners.$inferInsert[]) {
    return db
        .insert(summoners)
        .values(rows)
        .onConflictDoUpdate({
            target: summoners.id,
            set: {
                gameName: sql`excluded.game_name`,
                tagLine: sql`excluded.tag_line`,
                profileIcon: sql`excluded.profile_icon`,
                summonerLevel: sql`excluded.summoner_level`,
                region: sql`excluded.region`,
                rank: sql`excluded.rank`,
                leaguePoints: sql`excluded.league_points`,
                wins: sql`excluded.wins`,
                losses: sql`excluded.losses`,
                ...keepHigherPeak,
                identityCheckedAt: sql`excluded.identity_checked_at`,
                updatedAt: new Date(),
            },
        })
}

export const summonerRefreshWorker = new Worker(
    'summoner-refresh',
    async () => {
        // Two independent staleness goals need two independent queues. Ranking by
        // updated_at alone starves the Challenger and Grandmaster rows, because the
        // leaderboard sync touches their updated_at every 5 minutes and they never reach
        // the head of this queue — so their identity would never be re-checked.
        const [rankBatch, identityBatch] = await Promise.all([
            db
                .select()
                .from(summoners)
                .orderBy(
                    sql`${summoners.updatedAt} ASC NULLS FIRST`,
                    desc(summoners.leaguePoints),
                )
                .limit(RANK_BATCH_SIZE),
            db
                .select()
                .from(summoners)
                .where(sql`${summoners.identityCheckedAt} IS NULL OR ${summoners.identityCheckedAt} < now() - make_interval(secs => ${IDENTITY_MIN_AGE_MS / 1000})`)
                .orderBy(sql`${summoners.identityCheckedAt} ASC NULLS FIRST`)
                .limit(IDENTITY_BATCH_SIZE),
        ])

        const batch = [...new Map([...rankBatch, ...identityBatch].map((row) => [row.id, row])).values()]

        if (batch.length === 0) {
            console.log('[SummonerRefresh] No summoners found')
            return
        }

        type Row = typeof summoners.$inferInsert
        type NameChange = typeof summonerNameChangeLogs.$inferInsert

        const rows: Row[] = []
        const nameChanges: NameChange[] = []
        const staleIds: string[] = []
        let identityChecks = 0
        let errors = 0

        const processSummoner = async (summonerRow: typeof batch[number]): Promise<Row> => {
            const needsIdentity = !summonerRow.identityCheckedAt
                || Date.now() - summonerRow.identityCheckedAt.getTime() > identityMaxAge(summonerRow.id)

            let region = summonerRow.region
            let entries = await getLeagueEntriesByPuuid(summonerRow.id, region)
            let soloQueue = findSoloQueue(entries)

            // An account that had a rank and now has none on its stored platform has
            // either dropped out of ranked or transferred. summoner-v4 still answers on
            // the old platform after a transfer, so ask account-v1 where it plays now.
            if (!soloQueue && summonerRow.rank) {
                const activeRegion = await getActiveRegion(summonerRow.id, region)

                if (activeRegion && activeRegion !== region) {
                    region = activeRegion
                    entries = await getLeagueEntriesByPuuid(summonerRow.id, region)
                    soloQueue = findSoloQueue(entries)
                }
            }

            let identity: { gameName: string; tagLine: string; profileIcon: number | null; summonerLevel: number | null } | null = null

            if (needsIdentity) {
                const [account, summoner] = await Promise.all([
                    getAccountByPuuid(summonerRow.id, region),
                    getSummonerByPuuid(summonerRow.id, region),
                ])

                identity = {
                    gameName: account.gameName,
                    tagLine: account.tagLine,
                    profileIcon: summoner.profileIconId,
                    summonerLevel: summoner.summonerLevel,
                }

                identityChecks++

                if (account.gameName !== summonerRow.gameName || account.tagLine !== summonerRow.tagLine) {
                    nameChanges.push({
                        summonerId: summonerRow.id,
                        oldGameName: summonerRow.gameName,
                        oldTagLine: summonerRow.tagLine,
                        newGameName: account.gameName,
                        newTagLine: account.tagLine,
                    })
                }
            }

            const nextRank = soloQueue ? `${soloQueue.tier} ${soloQueue.rank}` : null
            const nextLp = soloQueue?.leaguePoints ?? 0
            return {
                id: summonerRow.id,
                gameName: identity?.gameName ?? summonerRow.gameName,
                tagLine: identity?.tagLine ?? summonerRow.tagLine,
                profileIcon: identity ? identity.profileIcon : summonerRow.profileIcon,
                summonerLevel: identity ? identity.summonerLevel : summonerRow.summonerLevel,
                region,
                rank: nextRank,
                leaguePoints: nextLp,
                wins: soloQueue?.wins ?? 0,
                losses: soloQueue?.losses ?? 0,
                peakedRank: nextRank,
                peakedLp: nextLp,
                identityCheckedAt: identity ? new Date() : summonerRow.identityCheckedAt,
            }
        }

        for (let index = 0; index < batch.length; index += RIOT_PARALLEL) {
            const chunk = batch.slice(index, index + RIOT_PARALLEL)
            const results = await Promise.allSettled(chunk.map(processSummoner))

            for (const [resultIndex, result] of results.entries()) {
                const summonerRow = chunk[resultIndex]!

                if (result.status === 'fulfilled') {
                    rows.push(result.value)
                    continue
                }

                errors++
                const error = result.reason as Error

                // Keep a vanished puuid from blocking the queue head forever.
                if (is404Error(error)) staleIds.push(summonerRow.id)

                console.error(`[SummonerRefresh] ${summonerRow.gameName}#${summonerRow.tagLine} (${summonerRow.region}) failed:`, error.message)
            }
        }

        for (let index = 0; index < rows.length; index += UPSERT_CHUNK) {
            const chunk = rows.slice(index, index + UPSERT_CHUNK)

            try {
                await upsertSummoners(chunk)
            } catch {
                // One bad row must not throw away the whole chunk, or the same rows stay
                // at the head of the queue and fail every batch.
                for (const row of chunk) {
                    try {
                        await upsertSummoners([row])
                    } catch (error) {
                        errors++
                        console.error(`[SummonerRefresh] ${row.gameName}#${row.tagLine} (${row.region}) save failed:`, (error as Error).message)
                    }
                }
            }
        }

        if (nameChanges.length > 0) {
            await db.insert(summonerNameChangeLogs).values(nameChanges)
        }

        if (staleIds.length > 0) {
            // Stamping both columns is what keeps a vanished puuid from pinning the head of
            // either queue: updated_at alone would leave identity_checked_at NULL, and the
            // identity query would hand the same dead rows back every batch.
            await db
                .update(summoners)
                .set({ updatedAt: new Date(), identityCheckedAt: new Date() })
                .where(inArray(summoners.id, staleIds))
        }

        console.log(`[SummonerRefresh] Batch finished: ${rows.length} updated, ${identityChecks} identity checks, ${nameChanges.length} name changes, ${errors} errors`)
    },
    { connection: redis, concurrency: 1, lockDuration: 600000, lockRenewTime: 300000 },
)
