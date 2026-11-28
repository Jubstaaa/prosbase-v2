import { relations } from 'drizzle-orm'
import {
    boolean,
    index,
    integer,
    pgTable,
    serial,
    timestamp,
    uniqueIndex,
    varchar,
} from 'drizzle-orm/pg-core'

import { summoners } from './summoners.ts'

export const seasons = pgTable(
    'seasons',
    {
        createdAt: timestamp('created_at').defaultNow().notNull(),
        id: serial('id').primaryKey(),
        name: varchar('name', { length: 191 }).notNull(),
        order: integer('order').notNull(),
        updatedAt: timestamp('updated_at'),
    },
    table => [
        uniqueIndex('seasons_name_idx').on(table.name),
        uniqueIndex('seasons_order_idx').on(table.order),
    ]
)

export const splits = pgTable(
    'splits',
    {
        createdAt: timestamp('created_at').defaultNow().notNull(),
        id: serial('id').primaryKey(),
        isCurrent: boolean('is_current').default(false).notNull(),
        name: varchar('name', { length: 191 }),
        order: integer('order').notNull(),
        seasonId: integer('season_id')
            .notNull()
            .references(() => seasons.id, { onDelete: 'cascade' }),
        updatedAt: timestamp('updated_at'),
    },
    table => [
        index('splits_season_id_idx').on(table.seasonId),
        uniqueIndex('splits_season_order_idx').on(table.seasonId, table.order),
    ]
)

export const splitRegionWindows = pgTable(
    'split_region_windows',
    {
        archivedAt: timestamp('archived_at'),
        createdAt: timestamp('created_at').defaultNow().notNull(),
        endAt: timestamp('end_at'),
        id: serial('id').primaryKey(),
        isArchived: boolean('is_archived').default(false).notNull(),
        regionCode: varchar('region_code', { length: 10 }).notNull(),
        splitId: integer('split_id')
            .notNull()
            .references(() => splits.id, { onDelete: 'cascade' }),
        updatedAt: timestamp('updated_at'),
    },
    table => [
        uniqueIndex('split_region_windows_unique_idx').on(
            table.splitId,
            table.regionCode
        ),
        index('split_region_windows_archived_idx').on(table.isArchived),
        index('split_region_windows_end_at_idx').on(table.endAt),
    ]
)

export const summonerArchives = pgTable(
    'summoner_archives',
    {
        createdAt: timestamp('created_at').defaultNow().notNull(),
        id: serial('id').primaryKey(),
        peakedLp: integer('peaked_lp').notNull().default(0),
        rank: varchar('rank', { length: 30 }),
        region: varchar('region', { length: 10 }),
        regionPosition: integer('region_position'),
        splitId: integer('split_id')
            .notNull()
            .references(() => splits.id, { onDelete: 'cascade' }),
        summonerId: varchar('summoner_id', { length: 100 })
            .notNull()
            .references(() => summoners.id, { onDelete: 'cascade' }),
    },
    table => [
        uniqueIndex('summoner_archives_unique_idx').on(
            table.summonerId,
            table.splitId
        ),
        index('summoner_archives_rank_idx').on(table.rank),
        index('summoner_archives_split_idx').on(table.splitId),
        index('summoner_archives_summoner_idx').on(table.summonerId),
    ]
)

export const seasonsRelations = relations(seasons, ({ many }) => ({
    splits: many(splits),
}))

export const splitsRelations = relations(splits, ({ many, one }) => ({
    archives: many(summonerArchives),
    regionWindows: many(splitRegionWindows),
    season: one(seasons, {
        fields: [splits.seasonId],
        references: [seasons.id],
    }),
}))

export const splitRegionWindowsRelations = relations(
    splitRegionWindows,
    ({ one }) => ({
        split: one(splits, {
            fields: [splitRegionWindows.splitId],
            references: [splits.id],
        }),
    })
)

export const summonerArchivesRelations = relations(
    summonerArchives,
    ({ one }) => ({
        split: one(splits, {
            fields: [summonerArchives.splitId],
            references: [splits.id],
        }),
        summoner: one(summoners, {
            fields: [summonerArchives.summonerId],
            references: [summoners.id],
        }),
    })
)
