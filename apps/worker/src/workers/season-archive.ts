import { Worker } from 'bullmq'
import { db, summoners, summonerArchives, splits, seasons, summonerRegions } from '@prosbase/db'
import { eq, isNotNull, and, desc } from 'drizzle-orm'
import { getLeagueEntriesByPuuid } from '@prosbase/riot-api'
import { redis } from '../redis.ts'

const API_KEY = process.env.RIOT_API_KEY!
const SEASON_CHECK_KEY = 'prosbase:current_split_id'

async function detectCurrentSplitFromRiot(): Promise<{ seasonId: number; splitId: number } | null> {
    const sampleSummoner = await db
        .select({
            puuid: summoners.puuid,
            region: summonerRegions.region,
        })
        .from(summoners)
        .innerJoin(summonerRegions, eq(summoners.summonerRegionId, summonerRegions.id))
        .where(and(isNotNull(summoners.playerId), isNotNull(summoners.puuid)))
        .limit(1)

    if (sampleSummoner.length === 0) return null

    try {
        const entries = await getLeagueEntriesByPuuid(
            sampleSummoner[0]!.puuid!,
            sampleSummoner[0]!.region,
            API_KEY,
        )

        const soloQ = entries.find((e) => e.queueType === 'RANKED_SOLO_5x5')
        if (!soloQ) return null

        // Riot API'nin league entry'sinde season bilgisi yoksa
        // DDragon'dan patch versiyonuyla tespit edebiliriz
        // Ama en güvenilir yol: DB'deki splits tablosundaki current_split flag'i
        // Worker her 6 saatte kontrol eder, admin dashboard'dan da manual tetiklenebilir

        return null
    } catch {
        return null
    }
}

export const seasonArchiveWorker = new Worker(
    'season-archive',
    async () => {
        console.log('[SeasonArchive] Checking for split change')

        // Mevcut aktif split'i bul
        const [currentSplit] = await db
            .select()
            .from(splits)
            .where(eq(splits.currentSplit, true))
            .limit(1)

        if (!currentSplit) {
            console.log('[SeasonArchive] No current split found in DB')
            return
        }

        // Redis'te son arşivlenen split'i kontrol et
        const lastArchivedSplitId = await redis.get(SEASON_CHECK_KEY)

        if (lastArchivedSplitId && Number(lastArchivedSplitId) >= currentSplit.id) {
            console.log(`[SeasonArchive] Already archived for split ${currentSplit.id}`)
            return
        }

        // Önceki split'i bul (arşivlenecek olan)
        const previousSplitId = currentSplit.id - 1
        if (previousSplitId <= 0) {
            await redis.set(SEASON_CHECK_KEY, currentSplit.id.toString())
            return
        }

        // Önceki split için zaten arşiv var mı kontrol et
        const existingArchive = await db
            .select({ id: summonerArchives.id })
            .from(summonerArchives)
            .where(eq(summonerArchives.splitId, previousSplitId))
            .limit(1)

        if (existingArchive.length > 0) {
            console.log(`[SeasonArchive] Split ${previousSplitId} already archived`)
            await redis.set(SEASON_CHECK_KEY, currentSplit.id.toString())
            return
        }

        // Tüm player-linked summoner'ları arşivle
        console.log(`[SeasonArchive] Archiving split ${previousSplitId}...`)

        const allSummoners = await db
            .select({
                id: summoners.id,
                rank: summoners.rank,
                leaguePoints: summoners.leaguePoints,
                peakedLp: summoners.peakedLp,
                peakedRank: summoners.peakedRank,
                peakedWins: summoners.peakedWins,
                peakedLosses: summoners.peakedLosses,
                wins: summoners.wins,
                losses: summoners.losses,
            })
            .from(summoners)
            .where(isNotNull(summoners.playerId))

        const archiveValues = allSummoners.map((s) => ({
            splitId: previousSplitId,
            summonerId: s.id,
            rank: s.rank,
            leaguePoints: s.leaguePoints,
            peakedLp: s.peakedLp,
            peakedRank: s.peakedRank,
            peakedWins: s.peakedWins,
            peakedLosses: s.peakedLosses,
            wins: s.wins,
            losses: s.losses,
        }))

        // Batch insert (500 per batch)
        const BATCH_SIZE = 500
        for (let i = 0; i < archiveValues.length; i += BATCH_SIZE) {
            const batch = archiveValues.slice(i, i + BATCH_SIZE)
            await db.insert(summonerArchives).values(batch)
        }

        // Peaked stats'ı sıfırla (yeni sezon için)
        await db
            .update(summoners)
            .set({
                peakedLp: 0,
                peakedRank: null,
                peakedWins: 0,
                peakedLosses: 0,
            })
            .where(isNotNull(summoners.playerId))

        await redis.set(SEASON_CHECK_KEY, currentSplit.id.toString())

        console.log(`[SeasonArchive] Archived ${archiveValues.length} summoners for split ${previousSplitId}. Peaked stats reset.`)
    },
    { connection: redis, concurrency: 1 },
)
