import { Worker } from 'bullmq'
import { db, summoners, summonerNameChangeLogs } from '@prosbase/db'
import { asc, desc, sql } from 'drizzle-orm'
import { redis } from '../redis.ts'
import { getAccountByPuuid, getLeagueEntriesByPuuid, getSummonerByPuuid } from '@prosbase/riot-api'

const BATCH_SIZE = 100
const PARALLEL_SUMMONER_REQUESTS = 8

const TIER_SCORES: Record<string, number> = {
    UNRANKED: 0,
    IRON: 1,
    BRONZE: 2,
    SILVER: 3,
    GOLD: 4,
    PLATINUM: 5,
    EMERALD: 6,
    DIAMOND: 7,
    MASTER: 8,
    GRANDMASTER: 9,
    CHALLENGER: 10,
}

function rankToScore(rank: string | null | undefined, lp = 0) {
    if (!rank) return 0
    const [tier = 'UNRANKED', division = 'IV'] = rank.toUpperCase().split(' ')
    const tierScore = TIER_SCORES[tier] ?? 0
    const divisionScore = ['IV', 'III', 'II', 'I'].indexOf(division)

    if (tierScore >= TIER_SCORES.MASTER) {
        return tierScore * 10000 + lp
    }

    return tierScore * 10000 + Math.max(divisionScore, 0) * 1000 + lp
}

function getHigherPeak(
    currentPeakRank: string | null,
    currentPeakLp: number | null,
    nextRank: string | null,
    nextLp: number,
) {
    const currentScore = rankToScore(currentPeakRank, currentPeakLp ?? 0)
    const nextScore = rankToScore(nextRank, nextLp)

    if (nextScore >= currentScore) {
        return {
            peakedRank: nextRank,
            peakedLp: nextLp,
        }
    }

    return {
        peakedRank: currentPeakRank,
        peakedLp: currentPeakLp ?? 0,
    }
}

export const summonerRefreshWorker = new Worker(
    'summoner-refresh',
    async () => {
        const batch = await db
            .select()
            .from(summoners)
            .orderBy(
                asc(sql`COALESCE(${summoners.updatedAt}, ${summoners.createdAt})`),
                desc(summoners.leaguePoints),
            )
            .limit(BATCH_SIZE)

        if (batch.length === 0) {
            console.log('[SummonerRefresh] No summoners found')
            return
        }

        let success = 0
        let changedNames = 0
        let errors = 0

        const processSummoner = async (summonerRow: typeof batch[number]) => {
            const [account, riotSummoner, leagueEntries] = await Promise.all([
                getAccountByPuuid(summonerRow.id, summonerRow.region),
                getSummonerByPuuid(summonerRow.id, summonerRow.region),
                getLeagueEntriesByPuuid(summonerRow.id, summonerRow.region),
            ])

            const soloQueue = leagueEntries.find((entry) => entry.queueType === 'RANKED_SOLO_5x5')
            const nextRank = soloQueue ? `${soloQueue.tier} ${soloQueue.rank}` : null
            const nextLp = soloQueue?.leaguePoints ?? 0
            const nextWins = soloQueue?.wins ?? 0
            const nextLosses = soloQueue?.losses ?? 0
            const { peakedRank, peakedLp } = getHigherPeak(
                summonerRow.peakedRank,
                summonerRow.peakedLp,
                nextRank,
                nextLp,
            )

            const gameNameChanged = account.gameName !== summonerRow.gameName
            const tagLineChanged = account.tagLine !== summonerRow.tagLine

            await db.transaction(async (tx) => {
                if (gameNameChanged || tagLineChanged) {
                    await tx.insert(summonerNameChangeLogs).values({
                        summonerId: summonerRow.id,
                        oldGameName: summonerRow.gameName,
                        oldTagLine: summonerRow.tagLine,
                        newGameName: account.gameName,
                        newTagLine: account.tagLine,
                    })
                }

                await tx
                    .update(summoners)
                    .set({
                        gameName: account.gameName,
                        tagLine: account.tagLine,
                        profileIcon: riotSummoner.profileIconId,
                        summonerLevel: riotSummoner.summonerLevel,
                        rank: nextRank,
                        leaguePoints: nextLp,
                        wins: nextWins,
                        losses: nextLosses,
                        peakedRank,
                        peakedLp,
                        updatedAt: new Date(),
                    })
                    .where(sql`${summoners.id} = ${summonerRow.id}`)
            })

            return { gameNameChanged, tagLineChanged }
        }

        for (let index = 0; index < batch.length; index += PARALLEL_SUMMONER_REQUESTS) {
            const chunk = batch.slice(index, index + PARALLEL_SUMMONER_REQUESTS)
            const results = await Promise.allSettled(chunk.map(processSummoner))

            results.forEach((result, resultIndex) => {
                const summonerRow = chunk[resultIndex]!

                if (result.status === 'fulfilled') {
                    success++
                    if (result.value.gameNameChanged || result.value.tagLineChanged) {
                        changedNames++
                    }
                    return
                }

                errors++
                const error = result.reason as Error
                console.error(`[SummonerRefresh] ${summonerRow.gameName}#${summonerRow.tagLine} (${summonerRow.region}) failed:`, error.message)
            })
        }

        console.log(`[SummonerRefresh] Batch finished: ${success} updated, ${changedNames} name changes, ${errors} errors`)
    },
    { connection: redis, concurrency: 2, lockDuration: 600000, lockRenewTime: 300000 },
)
