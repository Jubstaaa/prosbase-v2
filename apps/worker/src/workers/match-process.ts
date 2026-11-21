import { UnrecoverableError, Worker } from 'bullmq'
import type { ConnectionOptions, Job } from 'bullmq'
import { db, matchList, matchInfo, teamMatchInfo, summoners } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { getTimelineCollection } from '@prosbase/match-db'
import { eq, inArray, sql } from 'drizzle-orm'
import { getMatchById, getMatchTimeline, RiotResponseError } from '@prosbase/riot-api'
import { SUMMONER_REGIONS } from '@prosbase/shared'
import type { Region, RiotMatchParticipant, RiotMatchTeam } from '@prosbase/shared'
import { z } from 'zod'
import { createLogger } from '../runtime/logger.ts'
import { QUEUE_NAMES } from '../queues.ts'

const log = createLogger('match-process')

const MIN_GAME_DURATION = 300

// The producer (match-collection) types its job data with the inferred type, so both sides of
// the queue agree on the shape; this side also parses what Redis hands back.
const matchProcessPayload = z.object({ matchListId: z.number().int().positive(), matchId: z.string().min(1) })
export type MatchProcessPayload = z.infer<typeof matchProcessPayload>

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

function toTeamRow(team: RiotMatchTeam, matchListId: number) {
    const bans = team.bans.toSorted((a, b) => a.pickTurn - b.pickTurn).map((b) => b.championId)

    return {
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
    }
}

interface ParticipantContext {
    matchListId: number
    durationMinutes: number
    gameStartTime: Date
    patch: string | null
}

function perMinute(value: number, durationMinutes: number) {
    return durationMinutes > 0 ? Math.round((value / durationMinutes) * 100) / 100 : 0
}

function toParticipantRow(p: RiotMatchParticipant, summonerId: string | null, context: ParticipantContext) {
    const primaryStyle = p.perks.styles.find((s) => s.description === 'primaryStyle')
    const subStyle = p.perks.styles.find((s) => s.description === 'subStyle')

    return {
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
        goldPerMinute: perMinute(p.goldEarned, context.durationMinutes),
        totalMinionsKilled: p.totalMinionsKilled,
        totalAllyJungleMinionsKilled: p.totalAllyJungleMinionsKilled,
        totalEnemyJungleMinionsKilled: p.totalEnemyJungleMinionsKilled,
        totalDamageDealt: p.totalDamageDealt,
        totalDamageDealtToChampions: p.totalDamageDealtToChampions,
        totalDamageTaken: p.totalDamageTaken,
        damagePerMinute: perMinute(p.totalDamageDealtToChampions, context.durationMinutes),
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
        matchListId: context.matchListId,
        summonerId,
        gameStartTime: context.gameStartTime,
        patch: context.patch,
    }
}

// What the timeline step would otherwise read back from Postgres. participantIds is only
// set when every participant row came back from this insert; after an earlier partial
// write the conflicting rows are not returned and the timeline reads them instead.
interface SavedMatch {
    patch: string | null
    participantIds?: Map<string | null, number>
}

// Returns null for a remake, which has nothing worth a timeline. The rows and the fetched
// flag commit together, so a job that dies halfway leaves nothing behind for its retry.
async function saveMatchInfo(
    matchListId: number,
    matchId: string,
    region: Region,
    { db, getMatchById }: MatchProcessDeps,
): Promise<SavedMatch | null> {
    const data = await getMatchById(matchId, region).catch(async (error: unknown) => {
        if (!(error instanceof RiotResponseError)) throw error
        // A retry gets the same shape back, and the sweep would re-queue the match for its whole
        // lookback. Skipped like a remake; the worker's failed handler logs the one line.
        await markSkipped(db, matchListId)
        throw new UnrecoverableError(`${matchId}: ${error.message}`)
    })

    if (data.info.gameDuration < MIN_GAME_DURATION) {
        await markSkipped(db, matchListId)
        return null
    }

    const context: ParticipantContext = {
        matchListId,
        durationMinutes: Math.floor(data.info.gameDuration / 60),
        gameStartTime: new Date(data.info.gameStartTimestamp),
        patch: toPatch(data.info.gameVersion),
    }

    const puuids = [...new Set(data.info.participants.map((p) => p.puuid))]
    const tracked = new Set(
        puuids.length > 0
            ? (await db.select({ id: summoners.id }).from(summoners).where(inArray(summoners.id, puuids))).map((row) => row.id)
            : [],
    )

    const teamRows = data.info.teams.map((team) => toTeamRow(team, matchListId))
    const participantRows = data.info.participants.map((p) => toParticipantRow(p, tracked.has(p.puuid) ? p.puuid : null, context))

    const inserted = await db.transaction(async (tx) => {
        if (teamRows.length > 0) await tx.insert(teamMatchInfo).values(teamRows).onConflictDoNothing()

        const rows =
            participantRows.length > 0
                ? await tx
                      .insert(matchInfo)
                      .values(participantRows)
                      .onConflictDoNothing(PARTICIPANT_CONFLICT)
                      .returning({ id: matchInfo.id, puuid: matchInfo.puuid })
                : []

        await tx
            .update(matchList)
            .set({
                gameStartTime: context.gameStartTime,
                gameDurationMinutes: context.durationMinutes,
                gameDurationSeconds: data.info.gameDuration % 60,
                gameVersion: data.info.gameVersion,
                isFetchedMatchInfo: true,
                updatedAt: new Date(),
            })
            .where(eq(matchList.id, matchListId))

        return rows
    })

    const complete = inserted.length === participantRows.length
    return {
        patch: context.patch,
        participantIds: complete ? new Map(inserted.map((row) => [row.puuid, row.id])) : undefined,
    }
}

function markSkipped(db: Database, matchListId: number) {
    return db.update(matchList).set({ isFetchedMatchInfo: true, isFetchedMatchTimeline: true }).where(eq(matchList.id, matchListId))
}

async function loadPatch(matchListId: number, db: Database) {
    const [match] = await db.select({ gameVersion: matchList.gameVersion }).from(matchList).where(eq(matchList.id, matchListId)).limit(1)
    return toPatch(match?.gameVersion ?? null)
}

async function loadParticipantIds(matchListId: number, db: Database) {
    const rows = await db.select({ id: matchInfo.id, puuid: matchInfo.puuid }).from(matchInfo).where(eq(matchInfo.matchListId, matchListId))
    return new Map(rows.map((row) => [row.puuid, row.id]))
}

async function saveTimeline(
    matchListId: number,
    matchId: string,
    region: Region,
    { db, getMatchTimeline, getTimelineCollection }: MatchProcessDeps,
    saved: SavedMatch | undefined,
) {
    const timeline = await getMatchTimeline(matchId, region)

    const patch = (saved ? saved.patch : await loadPatch(matchListId, db)) ?? ''
    const matchInfoIdByPuuid = saved?.participantIds ?? (await loadParticipantIds(matchListId, db))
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

export async function processMatch(job: Pick<Job, 'data'>, overrides: Partial<MatchProcessDeps> = {}) {
    const deps = { ...defaultDeps, ...overrides }
    const { db } = deps
    const payload = matchProcessPayload.safeParse(job.data)
    // A malformed job can never succeed, so it is dropped instead of retried.
    if (!payload.success) {
        log.error({ data: job.data, issue: z.prettifyError(payload.error) }, 'Dropping match-process job with an invalid payload')
        return
    }
    const { matchListId, matchId } = payload.data
    const region = extractRegion(matchId)

    const [match] = await db
        .select({ isFetchedMatchInfo: matchList.isFetchedMatchInfo, isFetchedMatchTimeline: matchList.isFetchedMatchTimeline })
        .from(matchList)
        .where(eq(matchList.id, matchListId))
        .limit(1)

    if (!match || (match.isFetchedMatchInfo && match.isFetchedMatchTimeline)) return

    // A job re-queued only for its timeline skips the match call it already paid for.
    let saved: SavedMatch | undefined
    if (!match.isFetchedMatchInfo) {
        const result = await saveMatchInfo(matchListId, matchId, region, deps)
        if (!result) return
        saved = result
    }

    // The job still succeeds with the info saved; match-collection re-queues matches
    // whose timeline is missing.
    try {
        await saveTimeline(matchListId, matchId, region, deps, saved)
    } catch (error) {
        log.warn({ err: error, matchId }, `${matchId} timeline failed, match-collection will re-queue it`)
    }

    // No cache purge here: probuilds uses cursor pagination (dup-safe) and a short
    // TTL, so new matches surface within the TTL without invalidating the cache on
    // every match (which would defeat caching under load).
}

export function createMatchProcessWorker(connection: ConnectionOptions) {
    return new Worker(
        QUEUE_NAMES.matchProcess,
        // BullMQ hands the processor a lock token as its second argument, which must not land in deps.
        (job) => processMatch(job),
        { connection, concurrency: 3, lockDuration: 30000, stalledInterval: 15000 },
    )
}
