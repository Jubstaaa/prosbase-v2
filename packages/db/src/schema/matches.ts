import { pgTable, serial, varchar, integer, boolean, real, timestamp, index, unique, uniqueIndex, foreignKey } from 'drizzle-orm/pg-core'
import { relations, sql } from 'drizzle-orm'
import { summoners } from './summoners.ts'

export const matchList = pgTable(
    'summoners_match_list',
    {
        id: serial('id').primaryKey(),
        matchId: varchar('match_id', { length: 128 }).unique().notNull(),
        region: varchar('region', { length: 128 }).notNull(),
        queueId: integer('queue_id'),
        isFetchedMatchInfo: boolean('is_fetched_match_info').default(false),
        isFetchedMatchTimeline: boolean('is_fetched_match_timeline').default(false),
        gameStartTime: timestamp('game_start_time'),
        gameDurationMinutes: integer('game_duration_minutes'),
        gameDurationSeconds: integer('game_duration_seconds'),
        gameVersion: varchar('game_version', { length: 128 }),
        createdAt: timestamp('created_at').defaultNow(),
        updatedAt: timestamp('updated_at'),
    },
    (table) => [
        index('match_list_region_idx').on(table.region),
        index('match_list_version_idx').on(table.gameVersion),
        index('match_list_fetched_info_idx').on(table.isFetchedMatchInfo),
        index('match_list_fetched_timeline_idx').on(table.isFetchedMatchTimeline),
        index('match_list_duration_idx').on(table.gameDurationMinutes),
        index('match_list_game_start_idx').on(table.gameStartTime),
    ],
)

export const matchInfo = pgTable(
    'summoners_match_info',
    {
        id: serial('id').primaryKey(),
        gameName: varchar('game_name', { length: 50 }),
        tagLine: varchar('tag_line', { length: 50 }),
        // Riot hands us the puuid for every participant. Storing it lets ghost discovery
        // work off match data alone, with no extra API calls to resolve a name to an id.
        puuid: varchar('puuid', { length: 100 }),
        champLevel: integer('champ_level'),
        item0: integer('item0'),
        item1: integer('item1'),
        item2: integer('item2'),
        item3: integer('item3'),
        item4: integer('item4'),
        item5: integer('item5'),
        item6: integer('item6'),
        roleBoundItem: integer('role_bound_item'),
        teamPosition: varchar('team_position', { length: 20 }),
        doubleKills: integer('double_kills'),
        pentaKills: integer('penta_kills'),
        quadraKills: integer('quadra_kills'),
        tripleKills: integer('triple_kills'),
        deaths: integer('deaths'),
        kills: integer('kills'),
        assists: integer('assists'),
        goldEarned: integer('gold_earned'),
        totalMinionsKilled: integer('total_minions_killed'),
        totalAllyJungleMinionsKilled: integer('total_ally_jungle_minions_killed'),
        totalEnemyJungleMinionsKilled: integer('total_enemy_jungle_minions_killed'),
        totalDamageDealt: integer('total_damage_dealt'),
        totalDamageDealtToChampions: integer('total_damage_dealt_to_champions'),
        totalDamageTaken: integer('total_damage_taken'),
        wardsKilled: integer('wards_killed'),
        wardsPlaced: integer('wards_placed'),
        runeDefense: integer('rune_defense'),
        runeFlex: integer('rune_flex'),
        runeOffense: integer('rune_offense'),
        primaryStyle: integer('primary_style'),
        primaryPerk1: integer('primary_perk1'),
        primaryPerk2: integer('primary_perk2'),
        primaryPerk3: integer('primary_perk3'),
        primaryPerk4: integer('primary_perk4'),
        subStyle: integer('sub_style'),
        subPerk1: integer('sub_perk1'),
        subPerk2: integer('sub_perk2'),
        summoner1Casts: integer('summoner1_casts'),
        summoner2Casts: integer('summoner2_casts'),
        summoner1Id: integer('summoner1_id'),
        summoner2Id: integer('summoner2_id'),
        kda: real('kda'),
        goldPerMinute: real('gold_per_minute'),
        damagePerMinute: real('damage_per_minute'),
        matchListId: integer('summoners_match_list_id'),
        // Removing an account detaches its games instead of erasing them: the rows stay as
        // untracked participants, so pentakill, pro-build and champion history survive.
        summonerId: varchar('summoner_id', { length: 100 }).references(() => summoners.id, { onDelete: 'set null' }),
        championId: integer('champion_id'),
        teamId: integer('team_id'),
        visionScore: integer('vision_score'),
        gameStartTime: timestamp('game_start_time'),
        patch: varchar('patch', { length: 16 }),
        createdAt: timestamp('created_at').defaultNow(),
        updatedAt: timestamp('updated_at'),
    },
    (table) => [
        // A unique index rather than a constraint: drizzle-kit push answers a new unique
        // constraint on a populated table with an interactive "truncate the table?" prompt.
        // Keyed on puuid because summoner_id is NULL for every untracked participant. Bots all
        // carry the puuid 'BOT', several per game, so they are left out; the worker's insert
        // must repeat this predicate word for word to use the index as its conflict target.
        uniqueIndex('match_info_match_puuid_idx')
            .on(table.matchListId, table.puuid)
            .where(sql`${table.puuid} <> 'BOT'`),
        // Named explicitly: the generated name is longer than Postgres' 63-character limit, so the
        // database stores it cut short, push no longer recognises it and drops and re-adds the
        // key on every deploy, re-validating all 12M rows under a write-blocking lock.
        foreignKey({
            name: 'summoners_match_info_summoners_match_list_id_summoners_match_li',
            columns: [table.matchListId],
            foreignColumns: [matchList.id],
        }),
        index('match_info_created_idx').on(table.createdAt),
        index('match_info_penta_idx').on(table.pentaKills),
        index('match_info_match_list_idx').on(table.matchListId),
        index('match_info_position_idx').on(table.teamPosition),
        index('match_info_summoner_idx').on(table.summonerId),
        index('match_info_champion_idx').on(table.championId),
        index('match_info_team_compound_idx').on(table.teamId, table.matchListId),
        index('match_info_game_start_idx').on(table.gameStartTime),
        index('match_info_champ_start_idx').on(table.championId, table.gameStartTime),
        index('match_info_patch_start_idx').on(table.patch, table.gameStartTime),
        // Pentakills are ~0.1% of rows; per-patch counts read only them (8.1s -> 0.3s on prod).
        index('match_info_penta_patch_idx')
            .on(table.patch, table.gameStartTime)
            .where(sql`penta_kills >= 1`),
        index('match_info_champ_patch_start_idx').on(table.championId, table.patch, table.gameStartTime),
        // A player's pro builds for a patch. Without it the feed walked every game of the patch
        // (20k rows, 660 ms on prod) to find one player's 21. Only tracked rows can match, so the
        // index skips the untracked half of the table. Built CONCURRENTLY on prod before release.
        index('match_info_summoner_patch_start_idx')
            .on(table.summonerId, table.patch, table.gameStartTime)
            .where(sql`summoner_id IS NOT NULL`),
        // Ghost discovery groups unstored participants by puuid over a rolling window. Without
        // this the scan measured 2.3s and tipped into JIT, and it only grows with the table.
        index('match_info_ghost_candidate_idx')
            .on(table.gameStartTime, table.puuid)
            .where(sql`summoner_id IS NULL AND puuid IS NOT NULL`),
    ],
)

export const teamMatchInfo = pgTable(
    'teams_match_info',
    {
        id: serial('id').primaryKey(),
        teamId: integer('team_id'),
        matchListId: integer('summoners_match_list_id'),
        baronKills: integer('baron_kills'),
        inhibitorKills: integer('inhibitor_kills'),
        towerKills: integer('tower_kills'),
        dragonKills: integer('dragon_kills'),
        win: boolean('win'),
        ban1: integer('ban1'),
        ban2: integer('ban2'),
        ban3: integer('ban3'),
        ban4: integer('ban4'),
        ban5: integer('ban5'),
        riftHeraldKills: integer('rift_herald_kills'),
        voidMonsterKills: integer('void_monster_kills'),
        createdAt: timestamp('created_at').defaultNow(),
        updatedAt: timestamp('updated_at'),
    },
    (table) => [
        unique('team_match_unique').on(table.teamId, table.matchListId),
        index('team_match_list_idx').on(table.matchListId),
        // Named to match the database; see summoners_match_info.
        foreignKey({
            name: 'teams_match_info_summoners_match_list_id_summoners_match_list_i',
            columns: [table.matchListId],
            foreignColumns: [matchList.id],
        }),
    ],
)

export const matchListSummoner = pgTable(
    'summoners_match_list_summoner',
    {
        id: serial('id').primaryKey(),
        matchListId: integer('summoners_match_list_id').notNull(),
        summonerId: varchar('summoner_id', { length: 100 })
            .references(() => summoners.id, { onDelete: 'cascade' })
            .notNull(),
        createdAt: timestamp('created_at').defaultNow().notNull(),
        updatedAt: timestamp('updated_at'),
    },
    (table) => [
        unique('match_list_summoner_unique').on(table.matchListId, table.summonerId),
        // Named to match the database; see summoners_match_info.
        foreignKey({
            name: 'summoners_match_list_summoner_summoners_match_list_id_summoners',
            columns: [table.matchListId],
            foreignColumns: [matchList.id],
        }).onDelete('cascade'),
    ],
)

export const matchListRelations = relations(matchList, ({ many }) => ({
    teamInfos: many(teamMatchInfo),
    matchListSummoners: many(matchListSummoner),
}))

export const matchInfoRelations = relations(matchInfo, ({ one }) => ({
    matchList: one(matchList, { fields: [matchInfo.matchListId], references: [matchList.id] }),
    summoner: one(summoners, { fields: [matchInfo.summonerId], references: [summoners.id] }),
}))

export const teamMatchInfoRelations = relations(teamMatchInfo, ({ one, many }) => ({
    matchList: one(matchList, { fields: [teamMatchInfo.matchListId], references: [matchList.id] }),
    playerInfos: many(matchInfo),
}))

export const matchListSummonerRelations = relations(matchListSummoner, ({ one }) => ({
    matchList: one(matchList, { fields: [matchListSummoner.matchListId], references: [matchList.id] }),
    summoner: one(summoners, { fields: [matchListSummoner.summonerId], references: [summoners.id] }),
}))
