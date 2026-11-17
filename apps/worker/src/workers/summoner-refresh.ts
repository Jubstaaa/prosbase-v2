import { Worker } from 'bullmq'
import { db, summoners, summonerNameChangeLogs } from '@prosbase/db'
import { desc, inArray, sql } from 'drizzle-orm'
import { redis } from '../redis.ts'
import { getAccountByPuuid, getLeagueEntriesByPuuid, getSummonerByPuuid } from '@prosbase/riot-api'
import type { RiotLeagueEntry, RiotSummonerResponse } from '@prosbase/types'

const RANK_BATCH_SIZE = 600
const IDENTITY_BATCH_SIZE = 60
const RIOT_PARALLEL = 30
const UPSERT_CHUNK = 200
const IDENTITY_MIN_AGE_MS = 3 * 60 * 60 * 1000
const IDENTITY_MAX_AGE_MS = 6 * 60 * 60 * 1000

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

const MASTER_SCORE = TIER_SCORES.MASTER ?? 8

function rankToScore(rank: string | null | undefined, lp = 0) {
    if (!rank) return 0
    const [tier = 'UNRANKED', division = 'IV'] = rank.toUpperCase().split(' ')
    const tierScore = TIER_SCORES[tier] ?? 0
    const divisionScore = ['IV', 'III', 'II', 'I'].indexOf(division)

    if (tierScore >= MASTER_SCORE) {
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

// summoner-v4 is the only endpoint that 404s for a puuid that is not on the platform.
// league-v4 answers 200 with an empty array instead, so it cannot detect a stale region.
async function resolveRegion(puuid: string, storedRegion: string) {
    let lastError: unknown = null

    for (const candidateRegion of getCandidateRegions(storedRegion)) {
        try {
            const riotSummoner = await getSummonerByPuuid(puuid, candidateRegion)
            return { region: candidateRegion, riotSummoner }
        } catch (error) {
            lastError = error
            if (!is404Error(error)) throw error
        }
    }

    throw lastError instanceof Error ? lastError : new Error('Unable to resolve summoner region')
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
                peakedRank: sql`excluded.peaked_rank`,
                peakedLp: sql`excluded.peaked_lp`,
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
            let riotSummoner: RiotSummonerResponse | null = null

            // An empty result is ambiguous: genuinely unranked, or the stored region moved.
            // Confirm with summoner-v4 before writing a null rank over real data.
            if (!soloQueue) {
                const resolved = await resolveRegion(summonerRow.id, region)
                riotSummoner = resolved.riotSummoner

                if (resolved.region !== region) {
                    region = resolved.region
                    entries = await getLeagueEntriesByPuuid(summonerRow.id, region)
                    soloQueue = findSoloQueue(entries)
                }
            }

            let identity: { gameName: string; tagLine: string; profileIcon: number | null; summonerLevel: number | null } | null = null

            if (needsIdentity) {
                const [account, summoner] = await Promise.all([
                    getAccountByPuuid(summonerRow.id, region),
                    riotSummoner ? Promise.resolve(riotSummoner) : getSummonerByPuuid(summonerRow.id, region),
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
            const { peakedRank, peakedLp } = getHigherPeak(
                summonerRow.peakedRank,
                summonerRow.peakedLp,
                nextRank,
                nextLp,
            )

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
                peakedRank,
                peakedLp,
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
