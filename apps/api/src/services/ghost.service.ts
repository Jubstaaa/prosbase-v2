import { db, summoners, summonerRegions, ranks, ghosts } from '@prosbase/db'
import { eq, isNull, desc, and } from 'drizzle-orm'

export async function getGhostPlayers(page = 1, limit = 50) {
    const offset = (Math.max(1, page) - 1) * limit

    const rows = await db
        .select({
            id: summoners.id,
            gameName: summoners.gameName,
            tagLine: summoners.tagLine,
            rank: summoners.rank,
            leaguePoints: summoners.leaguePoints,
            wins: summoners.wins,
            losses: summoners.losses,
            profileIcon: summoners.profileIcon,
            summonerLevel: summoners.summonerLevel,
            regionCode: summonerRegions.code,
            regionName: summonerRegions.name,
            rankOrder: ranks.order,
        })
        .from(summoners)
        .innerJoin(summonerRegions, eq(summoners.summonerRegionId, summonerRegions.id))
        .leftJoin(ranks, eq(summoners.rank, ranks.id))
        .where(isNull(summoners.playerId))
        .orderBy(desc(ranks.order), desc(summoners.leaguePoints))
        .limit(limit)
        .offset(offset)

    return rows
}

export async function getGhostDetail(summonerId: number) {
    const [summoner] = await db
        .select({
            id: summoners.id,
            gameName: summoners.gameName,
            tagLine: summoners.tagLine,
            rank: summoners.rank,
            leaguePoints: summoners.leaguePoints,
            wins: summoners.wins,
            losses: summoners.losses,
            profileIcon: summoners.profileIcon,
            summonerLevel: summoners.summonerLevel,
            regionCode: summonerRegions.code,
            regionName: summonerRegions.name,
        })
        .from(summoners)
        .innerJoin(summonerRegions, eq(summoners.summonerRegionId, summonerRegions.id))
        .where(and(eq(summoners.id, summonerId), isNull(summoners.playerId)))
        .limit(1)

    if (!summoner) return null

    const ghostInfo = await db
        .select()
        .from(ghosts)
        .where(eq(ghosts.summonerId, summonerId))
        .limit(1)

    return {
        ...summoner,
        ghost: ghostInfo[0] ?? null,
    }
}

export async function submitGhostClaim(data: {
    summonerId: number
    name: string
    surname: string
    role: string
    proof: string
    socialMediaAccounts: string
}) {
    await db.insert(ghosts).values({
        summonerId: data.summonerId,
        name: data.name,
        surname: data.surname,
        role: data.role,
        proof: data.proof,
        socialMediaAccounts: data.socialMediaAccounts,
    }).onConflictDoNothing()
}
