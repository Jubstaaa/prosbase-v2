import { Worker } from 'bullmq'
import { db, summoners, summonerNameChangeLogs } from '@prosbase/db'
import { asc, desc, sql } from 'drizzle-orm'
import { redis } from '../redis.ts'
import { getAccountByPuuid, getLeagueEntriesByPuuid, getSummonerByPuuid } from '@prosbase/riot-api'

const BATCH_SIZE = 100
const PARALLEL_SUMMONER_REQUESTS = 8
const REGION_FALLBACKS: Record<string, string[]> = {
    EUW: ['EUW', 'EUNE', 'TR', 'RU', 'ME'],
    EUNE: ['EUNE', 'EUW', 'TR', 'RU', 'ME'],
    TR: ['TR', 'EUW', 'EUNE', 'RU', 'ME'],
    RU: ['RU', 'EUW', 'EUNE', 'TR', 'ME'],
    ME: ['ME', 'TR', 'EUW', 'EUNE', 'RU'],
    KR: ['KR', 'JP'],
    JP: ['JP', 'KR'],
    NA: ['NA', 'BR', 'LAN', 'LAS', 'OCE'],
    BR: ['BR', 'NA', 'LAN', 'LAS', 'OCE'],
    LAN: ['LAN', 'LAS', 'NA', 'BR', 'OCE'],
    LAS: ['LAS', 'LAN', 'NA', 'BR', 'OCE'],
    OCE: ['OCE', 'NA', 'BR', 'LAN', 'LAS'],
    SG: ['SG', 'PH', 'TH', 'TW', 'VN'],
    PH: ['PH', 'SG', 'TH', 'TW', 'VN'],
    TH: ['TH', 'SG', 'PH', 'TW', 'VN'],
    TW: ['TW', 'SG', 'PH', 'TH', 'VN'],
    VN: ['VN', 'TW', 'SG', 'PH', 'TH'],
}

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

function is404Error(error: unknown) {
    if (!(error instanceof Error)) return false
    return error.message.includes('404')
}

function getCandidateRegions(region: string) {
    const normalized = region.toUpperCase()
    return REGION_FALLBACKS[normalized] ?? [normalized]
}

async function resolveCurrentSummonerState(puuid: string, region: string) {
    const account = await getAccountByPuuid(puuid, region)
    const candidateRegions = getCandidateRegions(region)

    let lastError: unknown = null

    for (const candidateRegion of candidateRegions) {
        try {
            const [riotSummoner, leagueEntries] = await Promise.all([
                getSummonerByPuuid(puuid, candidateRegion),
                getLeagueEntriesByPuuid(puuid, candidateRegion),
            ])

            return {
                account,
                riotSummoner,
                leagueEntries,
                region: candidateRegion,
            }
        } catch (error) {
            lastError = error
            if (!is404Error(error)) throw error
        }
    }

    throw lastError instanceof Error ? lastError : new Error('Unable to resolve summoner state')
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
            const { account, riotSummoner, leagueEntries, region } = await resolveCurrentSummonerState(
                summonerRow.id,
                summonerRow.region,
            )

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
                        region,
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

            for (const [resultIndex, result] of results.entries()) {
                const summonerRow = chunk[resultIndex]!

                if (result.status === 'fulfilled') {
                    success++
                    if (result.value.gameNameChanged || result.value.tagLineChanged) {
                        changedNames++
                    }
                    continue
                }

                errors++
                const error = result.reason as Error

                if (is404Error(error)) {
                    await db
                        .update(summoners)
                        .set({ updatedAt: new Date() })
                        .where(sql`${summoners.id} = ${summonerRow.id}`)
                }

                console.error(`[SummonerRefresh] ${summonerRow.gameName}#${summonerRow.tagLine} (${summonerRow.region}) failed:`, error.message)
            }
        }

        console.log(`[SummonerRefresh] Batch finished: ${success} updated, ${changedNames} name changes, ${errors} errors`)
    },
    { connection: redis, concurrency: 2, lockDuration: 600000, lockRenewTime: 300000 },
)
