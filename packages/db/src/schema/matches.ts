import { relations, sql } from 'drizzle-orm'
import {
    boolean,
    foreignKey,
    index,
    integer,
    pgTable,
    real,
    serial,
    timestamp,
    unique,
    uniqueIndex,
    varchar,
} from 'drizzle-orm/pg-core'

import { summoners } from './summoners.ts'

export const matchList = pgTable(
    'summoners_match_list',
    {
        createdAt: timestamp('created_at').defaultNow(),
        gameDurationMinutes: integer('game_duration_minutes'),
        gameDurationSeconds: integer('game_duration_seconds'),
        gameStartTime: timestamp('game_start_time'),
        gameVersion: varchar('game_version', { length: 128 }),
        id: serial('id').primaryKey(),
        isFetchedMatchInfo: boolean('is_fetched_match_info').default(false),
        isFetchedMatchTimeline: boolean('is_fetched_match_timeline').default(
            false
        ),
        matchId: varchar('match_id', { length: 128 }).unique().notNull(),
        queueId: integer('queue_id'),
        region: varchar('region', { length: 128 }).notNull(),
        updatedAt: timestamp('updated_at'),
    },
    table => [
        index('match_list_region_idx').on(table.region),
        index('match_list_version_idx').on(table.gameVersion),
        index('match_list_fetched_info_idx').on(table.isFetchedMatchInfo),
        index('match_list_fetched_timeline_idx').on(
            table.isFetchedMatchTimeline
        ),
        index('match_list_duration_idx').on(table.gameDurationMinutes),
        index('match_list_game_start_idx').on(table.gameStartTime),
    ]
)

export const matchInfo = pgTable(
    'summoners_match_info',
    {
        assists: integer('assists'),
        championId: integer('champion_id'),
        champLevel: integer('champ_level'),
        createdAt: timestamp('created_at').defaultNow(),
        damagePerMinute: real('damage_per_minute'),
        deaths: integer('deaths'),
        doubleKills: integer('double_kills'),
        gameName: varchar('game_name', { length: 50 }),
        gameStartTime: timestamp('game_start_time'),
        goldEarned: integer('gold_earned'),
        goldPerMinute: real('gold_per_minute'),
        id: serial('id').primaryKey(),
        item0: integer('item0'),
        item1: integer('item1'),
        item2: integer('item2'),
        item3: integer('item3'),
        item4: integer('item4'),
        item5: integer('item5'),
        item6: integer('item6'),
        kda: real('kda'),
        kills: integer('kills'),
        matchListId: integer('summoners_match_list_id'),
        patch: varchar('patch', { length: 16 }),
        pentaKills: integer('penta_kills'),
        primaryPerk1: integer('primary_perk1'),
        primaryPerk2: integer('primary_perk2'),
        primaryPerk3: integer('primary_perk3'),
        primaryPerk4: integer('primary_perk4'),
        primaryStyle: integer('primary_style'),

        puuid: varchar('puuid', { length: 100 }),
        quadraKills: integer('quadra_kills'),
        roleBoundItem: integer('role_bound_item'),
        runeDefense: integer('rune_defense'),
        runeFlex: integer('rune_flex'),
        runeOffense: integer('rune_offense'),
        subPerk1: integer('sub_perk1'),
        subPerk2: integer('sub_perk2'),
        subStyle: integer('sub_style'),
        summoner1Casts: integer('summoner1_casts'),
        summoner1Id: integer('summoner1_id'),
        summoner2Casts: integer('summoner2_casts'),
        summoner2Id: integer('summoner2_id'),

        summonerId: varchar('summoner_id', { length: 100 }).references(
            () => summoners.id,
            { onDelete: 'set null' }
        ),
        tagLine: varchar('tag_line', { length: 50 }),
        teamId: integer('team_id'),
        teamPosition: varchar('team_position', { length: 20 }),
        totalAllyJungleMinionsKilled: integer(
            'total_ally_jungle_minions_killed'
        ),
        totalDamageDealt: integer('total_damage_dealt'),
        totalDamageDealtToChampions: integer('total_damage_dealt_to_champions'),
        totalDamageTaken: integer('total_damage_taken'),
        totalEnemyJungleMinionsKilled: integer(
            'total_enemy_jungle_minions_killed'
        ),
        totalMinionsKilled: integer('total_minions_killed'),
        tripleKills: integer('triple_kills'),
        updatedAt: timestamp('updated_at'),
        visionScore: integer('vision_score'),
        wardsKilled: integer('wards_killed'),
        wardsPlaced: integer('wards_placed'),
    },
    table => [
        uniqueIndex('match_info_match_puuid_idx')
            .on(table.matchListId, table.puuid)
            .where(sql`${table.puuid} <> 'BOT'`),

        foreignKey({
            columns: [table.matchListId],
            foreignColumns: [matchList.id],
            name: 'summoners_match_info_summoners_match_list_id_summoners_match_li',
        }),
        index('match_info_created_idx').on(table.createdAt),
        index('match_info_penta_idx').on(table.pentaKills),
        index('match_info_match_list_idx').on(table.matchListId),
        index('match_info_position_idx').on(table.teamPosition),
        index('match_info_summoner_idx').on(table.summonerId),
        index('match_info_champion_idx').on(table.championId),
        index('match_info_team_compound_idx').on(
            table.teamId,
            table.matchListId
        ),
        index('match_info_game_start_idx').on(table.gameStartTime),
        index('match_info_champ_start_idx').on(
            table.championId,
            table.gameStartTime
        ),
        index('match_info_patch_start_idx').on(
            table.patch,
            table.gameStartTime
        ),

        index('match_info_penta_patch_idx')
            .on(table.patch, table.gameStartTime)
            .where(sql`penta_kills >= 1`),
        index('match_info_champ_patch_start_idx').on(
            table.championId,
            table.patch,
            table.gameStartTime
        ),

        index('match_info_summoner_patch_start_idx')
            .on(table.summonerId, table.patch, table.gameStartTime)
            .where(sql`summoner_id IS NOT NULL`),

        index('match_info_ghost_candidate_idx')
            .on(table.gameStartTime, table.puuid)
            .where(sql`summoner_id IS NULL AND puuid IS NOT NULL`),
    ]
)

export const teamMatchInfo = pgTable(
    'teams_match_info',
    {
        ban1: integer('ban1'),
        ban2: integer('ban2'),
        ban3: integer('ban3'),
        ban4: integer('ban4'),
        ban5: integer('ban5'),
        baronKills: integer('baron_kills'),
        createdAt: timestamp('created_at').defaultNow(),
        dragonKills: integer('dragon_kills'),
        id: serial('id').primaryKey(),
        inhibitorKills: integer('inhibitor_kills'),
        matchListId: integer('summoners_match_list_id'),
        riftHeraldKills: integer('rift_herald_kills'),
        teamId: integer('team_id'),
        towerKills: integer('tower_kills'),
        updatedAt: timestamp('updated_at'),
        voidMonsterKills: integer('void_monster_kills'),
        win: boolean('win'),
    },
    table => [
        unique('team_match_unique').on(table.teamId, table.matchListId),
        index('team_match_list_idx').on(table.matchListId),

        foreignKey({
            columns: [table.matchListId],
            foreignColumns: [matchList.id],
            name: 'teams_match_info_summoners_match_list_id_summoners_match_list_i',
        }),
    ]
)

export const matchListSummoner = pgTable(
    'summoners_match_list_summoner',
    {
        createdAt: timestamp('created_at').defaultNow().notNull(),
        id: serial('id').primaryKey(),
        matchListId: integer('summoners_match_list_id').notNull(),
        summonerId: varchar('summoner_id', { length: 100 })
            .references(() => summoners.id, { onDelete: 'cascade' })
            .notNull(),
        updatedAt: timestamp('updated_at'),
    },
    table => [
        unique('match_list_summoner_unique').on(
            table.matchListId,
            table.summonerId
        ),

        foreignKey({
            columns: [table.matchListId],
            foreignColumns: [matchList.id],
            name: 'summoners_match_list_summoner_summoners_match_list_id_summoners',
        }).onDelete('cascade'),
    ]
)

export const matchListRelations = relations(matchList, ({ many }) => ({
    matchListSummoners: many(matchListSummoner),
    teamInfos: many(teamMatchInfo),
}))

export const matchInfoRelations = relations(matchInfo, ({ one }) => ({
    matchList: one(matchList, {
        fields: [matchInfo.matchListId],
        references: [matchList.id],
    }),
    summoner: one(summoners, {
        fields: [matchInfo.summonerId],
        references: [summoners.id],
    }),
}))

export const teamMatchInfoRelations = relations(
    teamMatchInfo,
    ({ many, one }) => ({
        matchList: one(matchList, {
            fields: [teamMatchInfo.matchListId],
            references: [matchList.id],
        }),
        playerInfos: many(matchInfo),
    })
)

export const matchListSummonerRelations = relations(
    matchListSummoner,
    ({ one }) => ({
        matchList: one(matchList, {
            fields: [matchListSummoner.matchListId],
            references: [matchList.id],
        }),
        summoner: one(summoners, {
            fields: [matchListSummoner.summonerId],
            references: [summoners.id],
        }),
    })
)
