import { relations } from 'drizzle-orm'
import {
    index,
    integer,
    pgTable,
    serial,
    timestamp,
    varchar,
} from 'drizzle-orm/pg-core'

import { players } from './players.ts'

export const summoners = pgTable(
    'summoners',
    {
        createdAt: timestamp('created_at').defaultNow().notNull(),
        gameName: varchar('game_name', { length: 255 }).notNull(),
        id: varchar('id', { length: 100 }).primaryKey(),
        identityCheckedAt: timestamp('identity_checked_at'),
        leaguePoints: integer('league_points').default(0),
        losses: integer('losses').default(0),
        peakedLp: integer('peaked_lp').default(0),
        peakedRank: varchar('peaked_rank', { length: 50 }),
        playerId: integer('player_id').references(() => players.id, {
            onDelete: 'set null',
        }),
        profileIcon: integer('profile_icon'),
        rank: varchar('rank', { length: 50 }),
        region: varchar('region', { length: 10 }).notNull(),
        summonerLevel: integer('summoner_level'),
        tagLine: varchar('tag_line', { length: 20 }).notNull(),
        updatedAt: timestamp('updated_at'),
        wins: integer('wins').default(0),
    },
    table => [
        index('summoners_riot_id_idx').on(
            table.gameName,
            table.tagLine,
            table.region
        ),
        index('summoners_player_idx').on(table.playerId),
        index('summoners_region_idx').on(table.region),
        index('summoners_updated_at_idx').on(table.updatedAt),

        index('summoners_game_name_trgm_idx').using(
            'gin',
            table.gameName.op('gin_trgm_ops')
        ),
    ]
)

export const summonerNameChangeLogs = pgTable(
    'summoner_name_change_logs',
    {
        createdAt: timestamp('created_at').defaultNow().notNull(),
        id: serial('id').primaryKey(),
        newGameName: varchar('new_game_name', { length: 255 }).notNull(),
        newTagLine: varchar('new_tag_line', { length: 20 }).notNull(),
        oldGameName: varchar('old_game_name', { length: 255 }).notNull(),
        oldTagLine: varchar('old_tag_line', { length: 20 }).notNull(),
        summonerId: varchar('summoner_id', { length: 100 })
            .notNull()
            .references(() => summoners.id, { onDelete: 'cascade' }),
    },
    table => [
        index('summoner_name_change_logs_summoner_idx').on(table.summonerId),
        index('summoner_name_change_logs_created_idx').on(table.createdAt),

        index('summoner_name_change_old_name_trgm_idx').using(
            'gin',
            table.oldGameName.op('gin_trgm_ops')
        ),
    ]
)

export const deletedSummoners = pgTable('deleted_summoners', {
    deletedAt: timestamp('deleted_at').defaultNow().notNull(),
    puuid: varchar('puuid', { length: 100 }).primaryKey(),
})

export const summonersRelations = relations(summoners, ({ many, one }) => ({
    nameChangeLogs: many(summonerNameChangeLogs),
    player: one(players, {
        fields: [summoners.playerId],
        references: [players.id],
    }),
}))

export const summonerNameChangeLogsRelations = relations(
    summonerNameChangeLogs,
    ({ one }) => ({
        summoner: one(summoners, {
            fields: [summonerNameChangeLogs.summonerId],
            references: [summoners.id],
        }),
    })
)
