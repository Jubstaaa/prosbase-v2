import type { Database } from '@prosbase/db'
import type { RiotMatchParticipant, RiotMatchTeam } from '@prosbase/shared/api'
import type { Region } from '@prosbase/shared/constants'
import type { ConnectionOptions, Job } from 'bullmq'

import {
    db,
    matchInfo,
    matchList,
    summoners,
    teamMatchInfo,
} from '@prosbase/db'
import { getTimelineCollection } from '@prosbase/match-db'
import {
    getMatchById,
    getMatchTimeline,
    RiotResponseError,
} from '@prosbase/riot-api'
import { SUMMONER_REGIONS } from '@prosbase/shared/constants'
import { UnrecoverableError, Worker } from 'bullmq'
import { eq, inArray, sql } from 'drizzle-orm'
import { z } from 'zod'

import { QUEUE_NAMES } from '../queues.ts'
import { createLogger } from '../runtime/logger.ts'

const log = createLogger('match-process')

const MIN_GAME_DURATION = 300

const matchProcessPayload = z.object({
    matchId: z.string().min(1),
    matchListId: z.number().int().positive(),
})
export interface MatchProcessDeps {
    db: Database
    getMatchById: typeof getMatchById
    getMatchTimeline: typeof getMatchTimeline
    getTimelineCollection: () => Pick<
        ReturnType<typeof getTimelineCollection>,
        'bulkWrite'
    >
}

export type MatchProcessPayload = z.infer<typeof matchProcessPayload>

const defaultDeps: MatchProcessDeps = {
    db,
    getMatchById,
    getMatchTimeline,
    getTimelineCollection,
}

interface ParticipantContext {
    durationMinutes: number
    gameStartTime: Date
    matchListId: number
    patch: null | string
}

type PerkStyle = RiotMatchParticipant['perks']['styles'][number]

interface SavedMatch {
    participantIds?: Map<null | string, number> | undefined
    patch: null | string
}

function computeKda(p: RiotMatchParticipant): number {
    return p.deaths === 0
        ? p.kills + p.assists
        : Math.round(((p.kills + p.assists) / p.deaths) * 100) / 100
}

function extractRegion(matchId: string): Region {
    const [prefix = ''] = matchId.split('_')
    const platform = prefix.toLowerCase()
    const region = SUMMONER_REGIONS.find(entry => entry.region === platform)
    if (!region) throw new Error(`Unknown platform in match id ${matchId}`)
    return region.region
}

async function loadParticipantIds(matchListId: number, db: Database) {
    const rows = await db
        .select({ id: matchInfo.id, puuid: matchInfo.puuid })
        .from(matchInfo)
        .where(eq(matchInfo.matchListId, matchListId))
    return new Map(rows.map(row => [row.puuid, row.id]))
}

async function loadPatch(matchListId: number, db: Database) {
    const [match] = await db
        .select({ gameVersion: matchList.gameVersion })
        .from(matchList)
        .where(eq(matchList.id, matchListId))
        .limit(1)
    return toPatch(match?.gameVersion ?? null)
}

function markSkipped(db: Database, matchListId: number) {
    return db
        .update(matchList)
        .set({ isFetchedMatchInfo: true, isFetchedMatchTimeline: true })
        .where(eq(matchList.id, matchListId))
}

function perMinute(value: number, durationMinutes: number) {
    return durationMinutes > 0
        ? Math.round((value / durationMinutes) * 100) / 100
        : 0
}

async function saveMatchInfo(
    matchListId: number,
    matchId: string,
    region: Region,
    { db, getMatchById }: MatchProcessDeps
): Promise<null | SavedMatch> {
    const data = await getMatchById(matchId, region).catch(
        async (error: unknown) => {
            if (!(error instanceof RiotResponseError)) throw error

            await markSkipped(db, matchListId)
            throw new UnrecoverableError(`${matchId}: ${error.message}`)
        }
    )

    if (data.info.gameDuration < MIN_GAME_DURATION) {
        await markSkipped(db, matchListId)
        return null
    }

    const context: ParticipantContext = {
        durationMinutes: Math.floor(data.info.gameDuration / 60),
        gameStartTime: new Date(data.info.gameStartTimestamp),
        matchListId,
        patch: toPatch(data.info.gameVersion),
    }

    const puuids = [...new Set(data.info.participants.map(p => p.puuid))]
    const tracked = new Set(
        puuids.length > 0
            ? (
                  await db
                      .select({ id: summoners.id })
                      .from(summoners)
                      .where(inArray(summoners.id, puuids))
              ).map(row => row.id)
            : []
    )

    const teamRows = data.info.teams.map(team => toTeamRow(team, matchListId))
    const participantRows = data.info.participants.map(p =>
        toParticipantRow(p, tracked.has(p.puuid) ? p.puuid : null, context)
    )

    const inserted = await db.transaction(async tx => {
        if (teamRows.length > 0)
            await tx
                .insert(teamMatchInfo)
                .values(teamRows)
                .onConflictDoNothing()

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
                gameDurationMinutes: context.durationMinutes,
                gameDurationSeconds: data.info.gameDuration % 60,
                gameStartTime: context.gameStartTime,
                gameVersion: data.info.gameVersion,
                isFetchedMatchInfo: true,
                updatedAt: new Date(),
            })
            .where(eq(matchList.id, matchListId))

        return rows
    })

    const complete = inserted.length === participantRows.length
    return {
        participantIds: complete
            ? new Map(inserted.map(row => [row.puuid, row.id]))
            : undefined,
        patch: context.patch,
    }
}

async function saveTimeline({
    deps: { db, getMatchTimeline, getTimelineCollection },
    matchId,
    matchListId,
    region,
    saved,
}: {
    deps: MatchProcessDeps
    matchId: string
    matchListId: number
    region: Region
    saved: SavedMatch | undefined
}) {
    const timeline = await getMatchTimeline(matchId, region)

    const patch = (saved ? saved.patch : await loadPatch(matchListId, db)) ?? ''
    const matchInfoIdByPuuid =
        saved?.participantIds ?? (await loadParticipantIds(matchListId, db))
    const createdAt = new Date()
    const allEvents = timeline.info.frames.flatMap(frame => frame.events)

    const docs = timeline.info.participants.flatMap(participant => {
        const matchInfoId = matchInfoIdByPuuid.get(participant.puuid)
        if (matchInfoId === undefined) return []

        const events = allEvents.filter(
            event => event.participantId === participant.participantId
        )

        return [
            {
                created_at: createdAt,
                events: {
                    item_purchases: events.flatMap(event =>
                        event.type === 'ITEM_PURCHASED' && event.itemId
                            ? [
                                  {
                                      item_id: event.itemId,
                                      timestamp: event.timestamp,
                                  },
                              ]
                            : []
                    ),
                    skill_level_ups: events.flatMap(event =>
                        event.type === 'SKILL_LEVEL_UP' &&
                        event.skillSlot &&
                        event.levelUpType === 'NORMAL'
                            ? [
                                  {
                                      skill_slot: event.skillSlot,
                                      timestamp: event.timestamp,
                                  },
                              ]
                            : []
                    ),
                },
                match_id: matchId,
                match_info_id: matchInfoId,
                match_list_id: matchListId,
                patch,
            },
        ]
    })

    if (docs.length > 0) {
        await getTimelineCollection().bulkWrite(
            docs.map(doc => ({
                updateOne: {
                    filter: { match_info_id: doc.match_info_id },
                    update: { $setOnInsert: doc },
                    upsert: true,
                },
            }))
        )
    }

    await db
        .update(matchList)
        .set({ isFetchedMatchTimeline: true, updatedAt: new Date() })
        .where(eq(matchList.id, matchListId))
}

const perkAt = (style: PerkStyle | undefined, index: number) =>
    style?.selections[index]?.perk ?? null

const styleId = (style: PerkStyle | undefined) => style?.style ?? null

function toParticipantRow(
    p: RiotMatchParticipant,
    summonerId: null | string,
    context: ParticipantContext
) {
    const primaryStyle = p.perks.styles.find(
        s => s.description === 'primaryStyle'
    )
    const subStyle = p.perks.styles.find(s => s.description === 'subStyle')

    return {
        assists: p.assists,
        championId: p.championId,
        champLevel: p.champLevel,
        damagePerMinute: perMinute(
            p.totalDamageDealtToChampions,
            context.durationMinutes
        ),
        deaths: p.deaths,
        doubleKills: p.doubleKills,
        gameName: p.riotIdGameName,
        gameStartTime: context.gameStartTime,
        goldEarned: p.goldEarned,
        goldPerMinute: perMinute(p.goldEarned, context.durationMinutes),
        item0: p.item0,
        item1: p.item1,
        item2: p.item2,
        item3: p.item3,
        item4: p.item4,
        item5: p.item5,
        item6: p.item6,
        kda: computeKda(p),
        kills: p.kills,
        matchListId: context.matchListId,
        patch: context.patch,
        pentaKills: p.pentaKills,
        primaryPerk1: perkAt(primaryStyle, 0),
        primaryPerk2: perkAt(primaryStyle, 1),
        primaryPerk3: perkAt(primaryStyle, 2),
        primaryPerk4: perkAt(primaryStyle, 3),
        primaryStyle: styleId(primaryStyle),
        puuid: p.puuid,
        quadraKills: p.quadraKills,
        roleBoundItem: p.roleBoundItem ?? null,
        runeDefense: p.perks.statPerks.defense,
        runeFlex: p.perks.statPerks.flex,
        runeOffense: p.perks.statPerks.offense,
        subPerk1: perkAt(subStyle, 0),
        subPerk2: perkAt(subStyle, 1),
        subStyle: styleId(subStyle),
        summoner1Casts: p.summoner1Casts,
        summoner1Id: p.summoner1Id,
        summoner2Casts: p.summoner2Casts,
        summoner2Id: p.summoner2Id,
        summonerId,
        tagLine: p.riotIdTagline,
        teamId: p.teamId,
        teamPosition: p.teamPosition,
        totalAllyJungleMinionsKilled: p.totalAllyJungleMinionsKilled,
        totalDamageDealt: p.totalDamageDealt,
        totalDamageDealtToChampions: p.totalDamageDealtToChampions,
        totalDamageTaken: p.totalDamageTaken,
        totalEnemyJungleMinionsKilled: p.totalEnemyJungleMinionsKilled,
        totalMinionsKilled: p.totalMinionsKilled,
        tripleKills: p.tripleKills,
        visionScore: p.visionScore,
        wardsKilled: p.wardsKilled,
        wardsPlaced: p.wardsPlaced,
    }
}

function toPatch(gameVersion: null | string) {
    return gameVersion ? gameVersion.split('.').slice(0, 2).join('.') : null
}

function toTeamRow(team: RiotMatchTeam, matchListId: number) {
    const bans = team.bans
        .toSorted((a, b) => a.pickTurn - b.pickTurn)
        .map(b => b.championId)

    return {
        ban1: bans[0] ?? null,
        ban2: bans[1] ?? null,
        ban3: bans[2] ?? null,
        ban4: bans[3] ?? null,
        ban5: bans[4] ?? null,
        baronKills: team.objectives.baron.kills,
        dragonKills: team.objectives.dragon.kills,
        inhibitorKills: team.objectives.inhibitor.kills,
        matchListId,
        riftHeraldKills: team.objectives.riftHerald.kills,
        teamId: team.teamId,
        towerKills: team.objectives.tower.kills,
        voidMonsterKills: team.objectives.horde?.kills ?? 0,
        win: team.win,
    }
}

export const PARTICIPANT_CONFLICT = {
    target: [matchInfo.matchListId, matchInfo.puuid],
    where: sql`${matchInfo.puuid} <> 'BOT'`,
}

export function createMatchProcessWorker(connection: ConnectionOptions) {
    return new Worker(
        QUEUE_NAMES.matchProcess,

        job => processMatch(job),
        {
            concurrency: 3,
            connection,
            lockDuration: 30000,
            stalledInterval: 15000,
        }
    )
}

export async function processMatch(
    job: Pick<Job, 'data'>,
    overrides: Partial<MatchProcessDeps> = {}
) {
    const deps = { ...defaultDeps, ...overrides }
    const { db } = deps
    const payload = matchProcessPayload.safeParse(job.data)

    if (!payload.success) {
        log.error(
            { data: job.data, issue: z.prettifyError(payload.error) },
            'Dropping match-process job with an invalid payload'
        )
        return
    }
    const { matchId, matchListId } = payload.data
    const region = extractRegion(matchId)

    const [match] = await db
        .select({
            isFetchedMatchInfo: matchList.isFetchedMatchInfo,
            isFetchedMatchTimeline: matchList.isFetchedMatchTimeline,
        })
        .from(matchList)
        .where(eq(matchList.id, matchListId))
        .limit(1)

    if (!match || (match.isFetchedMatchInfo && match.isFetchedMatchTimeline))
        return

    let saved: SavedMatch | undefined
    if (!match.isFetchedMatchInfo) {
        const result = await saveMatchInfo(matchListId, matchId, region, deps)
        if (!result) return
        saved = result
    }

    try {
        await saveTimeline({ deps, matchId, matchListId, region, saved })
    } catch (error) {
        log.warn(
            { err: error, matchId },
            `${matchId} timeline failed, match-collection will re-queue it`
        )
    }
}
