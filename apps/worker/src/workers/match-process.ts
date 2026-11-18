import { Worker } from 'bullmq'
import type { ConnectionOptions, Job } from 'bullmq'
import { db, matchList, matchInfo, teamMatchInfo, summoners } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { getTimelineCollection } from '@prosbase/match-db'
import { eq, sql } from 'drizzle-orm'
import { getMatchById, getMatchTimeline } from '@prosbase/riot-api'
import { SUMMONER_REGIONS } from '@prosbase/types'
import type { Region, RiotMatchParticipant } from '@prosbase/types'

const MIN_GAME_DURATION = 300

export interface MatchProcessDeps {
    db: Database
    getMatchById: typeof getMatchById
    getMatchTimeline: typeof getMatchTimeline
    getTimelineCollection: () => Pick<ReturnType<typeof getTimelineCollection>, 'bulkWrite'>
}

const defaultDeps: MatchProcessDeps = { db, getMatchById, getMatchTimeline, getTimelineCollection }

function extractRegion(matchId: string): Region {
    const prefix = matchId.split('_')[0]!.toLowerCase()
    const region = SUMMONER_REGIONS.find((entry) => entry.region === prefix)
    if (!region) throw new Error(`Unknown platform in match id ${matchId}`)
    return region.region
}

function toPatch(gameVersion: string | null) {
    return gameVersion ? gameVersion.split('.').slice(0, 2).join('.') : null
}

function computeKda(p: RiotMatchParticipant): number {
    return p.deaths === 0 ? p.kills + p.assists : Math.round(((p.kills + p.assists) / p.deaths) * 100) / 100
}

// Returns false for a remake, which has nothing worth a timeline. The fetched flag is
// written last so a job that dies halfway redoes the whole section on its retry.
async function saveMatchInfo(matchListId: number, matchId: string, region: Region, { db, getMatchById }: MatchProcessDeps) {
    const data = await getMatchById(matchId, region)

    if (data.info.gameDuration < MIN_GAME_DURATION) {
        await db.update(matchList).set({ isFetchedMatchInfo: true, isFetchedMatchTimeline: true }).where(eq(matchList.id, matchListId))
        return false
    }

    const durationMinutes = Math.floor(data.info.gameDuration / 60)
    const gameStartTime = new Date(data.info.gameStartTimestamp)

    for (const team of data.info.teams) {
        const bans = team.bans.sort((a, b) => a.pickTurn - b.pickTurn).map((b) => b.championId)

        await db
            .insert(teamMatchInfo)
            .values({
                teamId: team.teamId,
                matchListId,
                win: team.win,
                baronKills: team.objectives.baron.kills,
                dragonKills: team.objectives.dragon.kills,
                towerKills: team.objectives.tower.kills,
                inhibitorKills: team.objectives.inhibitor.kills,
                riftHeraldKills: team.objectives.riftHerald.kills,
                voidMonsterKills: team.objectives.horde?.kills ?? 0,
                ban1: bans[0] ?? null,
                ban2: bans[1] ?? null,
                ban3: bans[2] ?? null,
                ban4: bans[3] ?? null,
                ban5: bans[4] ?? null,
            })
            .onConflictDoNothing()
    }

    for (const p of data.info.participants) {
        const [summoner] = await db.select({ id: summoners.id }).from(summoners).where(eq(summoners.id, p.puuid)).limit(1)

        const primaryStyle = p.perks.styles.find((s) => s.description === 'primaryStyle')
        const subStyle = p.perks.styles.find((s) => s.description === 'subStyle')

        await db
            .insert(matchInfo)
            .values({
                gameName: p.riotIdGameName,
                tagLine: p.riotIdTagline,
                puuid: p.puuid,
                champLevel: p.champLevel,
                championId: p.championId,
                teamId: p.teamId,
                teamPosition: p.teamPosition,
                kills: p.kills,
                deaths: p.deaths,
                assists: p.assists,
                kda: computeKda(p),
                item0: p.item0,
                item1: p.item1,
                item2: p.item2,
                item3: p.item3,
                item4: p.item4,
                item5: p.item5,
                item6: p.item6,
                roleBoundItem: p.roleBoundItem ?? null,
                goldEarned: p.goldEarned,
                goldPerMinute: durationMinutes > 0 ? Math.round((p.goldEarned / durationMinutes) * 100) / 100 : 0,
                totalMinionsKilled: p.totalMinionsKilled,
                totalAllyJungleMinionsKilled: p.totalAllyJungleMinionsKilled,
                totalEnemyJungleMinionsKilled: p.totalEnemyJungleMinionsKilled,
                totalDamageDealt: p.totalDamageDealt,
                totalDamageDealtToChampions: p.totalDamageDealtToChampions,
                totalDamageTaken: p.totalDamageTaken,
                damagePerMinute: durationMinutes > 0 ? Math.round((p.totalDamageDealtToChampions / durationMinutes) * 100) / 100 : 0,
                wardsKilled: p.wardsKilled,
                wardsPlaced: p.wardsPlaced,
                visionScore: p.visionScore,
                doubleKills: p.doubleKills,
                tripleKills: p.tripleKills,
                quadraKills: p.quadraKills,
                pentaKills: p.pentaKills,
                summoner1Id: p.summoner1Id,
                summoner2Id: p.summoner2Id,
                summoner1Casts: p.summoner1Casts,
                summoner2Casts: p.summoner2Casts,
                primaryStyle: primaryStyle?.style ?? null,
                primaryPerk1: primaryStyle?.selections[0]?.perk ?? null,
                primaryPerk2: primaryStyle?.selections[1]?.perk ?? null,
                primaryPerk3: primaryStyle?.selections[2]?.perk ?? null,
                primaryPerk4: primaryStyle?.selections[3]?.perk ?? null,
                subStyle: subStyle?.style ?? null,
                subPerk1: subStyle?.selections[0]?.perk ?? null,
                subPerk2: subStyle?.selections[1]?.perk ?? null,
                runeDefense: p.perks.statPerks.defense,
                runeFlex: p.perks.statPerks.flex,
                runeOffense: p.perks.statPerks.offense,
                matchListId,
                summonerId: summoner?.id ?? null,
                gameStartTime,
                patch: toPatch(data.info.gameVersion),
            })
            .onConflictDoNothing(PARTICIPANT_CONFLICT)
    }

    await db
        .update(matchList)
        .set({
            gameStartTime,
            gameDurationMinutes: durationMinutes,
            gameDurationSeconds: data.info.gameDuration % 60,
            gameVersion: data.info.gameVersion,
            isFetchedMatchInfo: true,
            updatedAt: new Date(),
        })
        .where(eq(matchList.id, matchListId))

    return true
}

async function saveTimeline(
    matchListId: number,
    matchId: string,
    region: Region,
    { db, getMatchTimeline, getTimelineCollection }: MatchProcessDeps,
) {
    const timeline = await getMatchTimeline(matchId, region)

    const [match] = await db.select({ gameVersion: matchList.gameVersion }).from(matchList).where(eq(matchList.id, matchListId)).limit(1)
    const matchInfoRows = await db
        .select({ id: matchInfo.id, puuid: matchInfo.puuid })
        .from(matchInfo)
        .where(eq(matchInfo.matchListId, matchListId))

    const matchInfoIdByPuuid = new Map(matchInfoRows.map((row) => [row.puuid, row.id]))
    const patch = toPatch(match?.gameVersion ?? null) ?? ''
    const createdAt = new Date()
    const allEvents = timeline.info.frames.flatMap((frame) => frame.events)

    const docs = timeline.info.participants.flatMap((participant) => {
        const matchInfoId = matchInfoIdByPuuid.get(participant.puuid)
        if (matchInfoId === undefined) return []

        const events = allEvents.filter((event) => event.participantId === participant.participantId)

        return [
            {
                match_id: matchId,
                match_list_id: matchListId,
                match_info_id: matchInfoId,
                patch,
                events: {
                    item_purchases: events
                        .filter((event) => event.type === 'ITEM_PURCHASED' && event.itemId)
                        .map((event) => ({ item_id: event.itemId!, timestamp: event.timestamp })),
                    skill_level_ups: events
                        .filter((event) => event.type === 'SKILL_LEVEL_UP' && event.skillSlot && event.levelUpType === 'NORMAL')
                        .map((event) => ({ skill_slot: event.skillSlot!, timestamp: event.timestamp })),
                },
                created_at: createdAt,
            },
        ]
    })

    if (docs.length > 0) {
        await getTimelineCollection().bulkWrite(
            docs.map((doc) => ({
                updateOne: {
                    filter: { match_info_id: doc.match_info_id },
                    update: { $setOnInsert: doc },
                    upsert: true,
                },
            })),
        )
    }

    await db.update(matchList).set({ isFetchedMatchTimeline: true, updatedAt: new Date() }).where(eq(matchList.id, matchListId))
}

// Matches match_info_match_puuid_idx, which is partial. The predicate is a literal on
// purpose: Postgres only matches a partial index it can prove from the statement's text,
// and a bound parameter is not provable (match-participant-conflict.test.ts).
export const PARTICIPANT_CONFLICT = {
    target: [matchInfo.matchListId, matchInfo.puuid],
    where: sql`${matchInfo.puuid} <> 'BOT'`,
}

export async function processMatch(job: Pick<Job, 'data'>, deps = defaultDeps) {
    const { db } = deps
    const { matchListId, matchId } = job.data as { matchListId: number; matchId: string }
    const region = extractRegion(matchId)

    const [match] = await db
        .select({ isFetchedMatchInfo: matchList.isFetchedMatchInfo, isFetchedMatchTimeline: matchList.isFetchedMatchTimeline })
        .from(matchList)
        .where(eq(matchList.id, matchListId))
        .limit(1)

    if (!match || (match.isFetchedMatchInfo && match.isFetchedMatchTimeline)) return

    // A job re-queued only for its timeline skips the match call it already paid for.
    if (!match.isFetchedMatchInfo && !(await saveMatchInfo(matchListId, matchId, region, deps))) return

    // The job still succeeds with the info saved; match-collection re-queues matches
    // whose timeline is missing.
    try {
        await saveTimeline(matchListId, matchId, region, deps)
    } catch (error) {
        console.error(`[MatchProcess] ${matchId} timeline failed:`, (error as Error).message)
    }

    // No cache purge here: probuilds uses cursor pagination (dup-safe) and a short
    // TTL, so new matches surface within the TTL without invalidating the cache on
    // every match (which would defeat caching under load).
}

export function createMatchProcessWorker(connection: ConnectionOptions) {
    return new Worker(
        'match-process',
        // BullMQ hands the processor a lock token as its second argument, which must not land in deps.
        (job) => processMatch(job),
        { connection, concurrency: 3, lockDuration: 30000, stalledInterval: 15000 },
    )
}
