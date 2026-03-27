import { pgTable, serial, varchar, integer, timestamp, boolean, uniqueIndex, index } from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import { summoners } from './summoners.ts'

export const seasons = pgTable('seasons', {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 191 }).notNull(),
    order: integer('order').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at'),
}, (table) => [
    uniqueIndex('seasons_name_idx').on(table.name),
    uniqueIndex('seasons_order_idx').on(table.order),
])

export const splits = pgTable('splits', {
    id: serial('id').primaryKey(),
    seasonId: integer('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 191 }),
    order: integer('order').notNull(),
    isCurrent: boolean('is_current').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at'),
}, (table) => [
    index('splits_season_id_idx').on(table.seasonId),
    uniqueIndex('splits_season_order_idx').on(table.seasonId, table.order),
])

export const splitRegionWindows = pgTable('split_region_windows', {
    id: serial('id').primaryKey(),
    splitId: integer('split_id').notNull().references(() => splits.id, { onDelete: 'cascade' }),
    regionCode: varchar('region_code', { length: 10 }).notNull(),
    endAt: timestamp('end_at'),
    isArchived: boolean('is_archived').default(false).notNull(),
    archivedAt: timestamp('archived_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at'),
}, (table) => [
    uniqueIndex('split_region_windows_unique_idx').on(table.splitId, table.regionCode),
    index('split_region_windows_archived_idx').on(table.isArchived),
    index('split_region_windows_end_at_idx').on(table.endAt),
])

export const summonerArchives = pgTable('summoner_archives', {
    id: serial('id').primaryKey(),
    summonerId: varchar('summoner_id', { length: 100 }).notNull().references(() => summoners.id, { onDelete: 'cascade' }),
    splitId: integer('split_id').notNull().references(() => splits.id, { onDelete: 'cascade' }),
    regionCode: varchar('region_code', { length: 10 }).notNull(),
    rank: varchar('rank', { length: 30 }),
    leaguePoints: integer('league_points').notNull().default(0),
    peakedLp: integer('peaked_lp').notNull().default(0),
    wins: integer('wins').notNull().default(0),
    losses: integer('losses').notNull().default(0),
    peakedRank: varchar('peaked_rank', { length: 30 }),
    peakedWins: integer('peaked_wins').notNull().default(0),
    peakedLosses: integer('peaked_losses').notNull().default(0),
    peakedUpdatedAt: timestamp('peaked_updated_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
    uniqueIndex('summoner_archives_unique_idx').on(table.summonerId, table.splitId, table.regionCode),
    index('summoner_archives_rank_idx').on(table.rank),
    index('summoner_archives_peaked_rank_idx').on(table.peakedRank),
    index('summoner_archives_split_idx').on(table.splitId),
    index('summoner_archives_summoner_idx').on(table.summonerId),
])

export const seasonsRelations = relations(seasons, ({ many }) => ({
    splits: many(splits),
}))

export const splitsRelations = relations(splits, ({ one, many }) => ({
    season: one(seasons, { fields: [splits.seasonId], references: [seasons.id] }),
    regionWindows: many(splitRegionWindows),
    archives: many(summonerArchives),
}))

export const splitRegionWindowsRelations = relations(splitRegionWindows, ({ one }) => ({
    split: one(splits, { fields: [splitRegionWindows.splitId], references: [splits.id] }),
}))

export const summonerArchivesRelations = relations(summonerArchives, ({ one }) => ({
    summoner: one(summoners, { fields: [summonerArchives.summonerId], references: [summoners.id] }),
    split: one(splits, { fields: [summonerArchives.splitId], references: [splits.id] }),
}))
