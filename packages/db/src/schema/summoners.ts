import { pgTable, serial, varchar, integer, boolean, timestamp, index, unique } from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import { players } from './players.ts'
import { summonerRegions } from './regions.ts'
import { ranks } from './ranks.ts'

export const summoners = pgTable('summoners', {
    id: serial('id').primaryKey(),
    playerId: integer('player_id').references(() => players.id, { onDelete: 'set null' }),
    puuid: varchar('puuid', { length: 100 }).unique(),
    encryptedSummonerId: varchar('encrypted_summoner_id', { length: 255 }),
    accountId: varchar('account_id', { length: 255 }),
    gameName: varchar('game_name', { length: 255 }),
    tagLine: varchar('tag_line', { length: 255 }),
    summonerRegionId: integer('summoner_region_id').references(() => summonerRegions.id).notNull(),
    rank: varchar('rank', { length: 50 }),
    profileIcon: integer('profile_icon').default(0).notNull(),
    leaguePoints: integer('league_points').default(0).notNull(),
    peakedLp: integer('peaked_lp').default(0).notNull(),
    peakedRank: varchar('peaked_rank', { length: 50 }),
    peakedWins: integer('peaked_wins').default(0).notNull(),
    peakedLosses: integer('peaked_losses').default(0).notNull(),
    wins: integer('wins').default(0).notNull(),
    losses: integer('losses').default(0).notNull(),
    summonerLevel: integer('summoner_level').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at'),
}, (table) => [
    index('summoners_player_idx').on(table.playerId),
    index('summoners_region_idx').on(table.summonerRegionId),
    index('summoners_rank_idx').on(table.rank),
    index('summoners_peaked_rank_idx').on(table.peakedRank),
])

export const summonerArchives = pgTable('summoner_archives', {
    id: serial('id').primaryKey(),
    splitId: integer('split_id').notNull(),
    summonerId: integer('summoner_id').references(() => summoners.id, { onDelete: 'cascade' }).notNull(),
    rank: varchar('rank', { length: 50 }),
    leaguePoints: integer('league_points').default(0).notNull(),
    peakedLp: integer('peaked_lp').default(0).notNull(),
    peakedRank: varchar('peaked_rank', { length: 50 }),
    peakedWins: integer('peaked_wins').default(0).notNull(),
    peakedLosses: integer('peaked_losses').default(0).notNull(),
    wins: integer('wins').default(0).notNull(),
    losses: integer('losses').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
    index('archives_summoner_idx').on(table.summonerId),
    index('archives_split_idx').on(table.splitId),
    index('archives_rank_idx').on(table.rank),
    index('archives_peaked_rank_idx').on(table.peakedRank),
])

export const streams = pgTable('streams', {
    playerId: integer('player_id').references(() => players.id, { onDelete: 'cascade' }).primaryKey(),
    isOnline: boolean('is_online').default(false).notNull(),
    username: varchar('username', { length: 255 }),
    viewerCount: integer('viewer_count').default(0).notNull(),
})

export const nameChangeLogs = pgTable('name_change_log', {
    id: serial('id').primaryKey(),
    oldGameName: varchar('old_game_name', { length: 255 }).notNull(),
    oldTagLine: varchar('old_tag_line', { length: 255 }).notNull(),
    newGameName: varchar('new_game_name', { length: 255 }).notNull(),
    newTagLine: varchar('new_tag_line', { length: 255 }).notNull(),
    summonerId: integer('summoner_id').references(() => summoners.id, { onDelete: 'cascade' }).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
}, (table) => [
    index('name_change_summoner_idx').on(table.summonerId),
])

export const ghosts = pgTable('ghosts', {
    id: serial('id').primaryKey(),
    summonerId: integer('summoner_id').references(() => summoners.id, { onDelete: 'cascade' }).notNull(),
    teamId: integer('team_id'),
    playerOld: varchar('player_old', { length: 50 }),
    countryId: integer('country_id'),
    name: varchar('name', { length: 30 }),
    surname: varchar('surname', { length: 30 }),
    role: varchar('role', { length: 30 }),
    proof: varchar('proof', { length: 1000 }),
    socialMediaAccounts: varchar('social_media_accounts', { length: 2000 }),
    playerId: integer('player_id'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at'),
}, (table) => [
    index('ghosts_summoner_idx').on(table.summonerId),
    index('ghosts_player_idx').on(table.playerId),
    index('ghosts_team_idx').on(table.teamId),
    index('ghosts_country_idx').on(table.countryId),
])

export const summonersRelations = relations(summoners, ({ one, many }) => ({
    player: one(players, { fields: [summoners.playerId], references: [players.id] }),
    summonerRegion: one(summonerRegions, { fields: [summoners.summonerRegionId], references: [summonerRegions.id] }),
    rankOrder: one(ranks, { fields: [summoners.rank], references: [ranks.id], relationName: 'rankRelation' }),
    peakedRankOrder: one(ranks, { fields: [summoners.peakedRank], references: [ranks.id], relationName: 'peakedRankRelation' }),
    archives: many(summonerArchives),
    nameChanges: many(nameChangeLogs),
    ghosts: many(ghosts),
}))

export const summonerArchivesRelations = relations(summonerArchives, ({ one }) => ({
    summoner: one(summoners, { fields: [summonerArchives.summonerId], references: [summoners.id] }),
}))

export const nameChangeLogsRelations = relations(nameChangeLogs, ({ one }) => ({
    summoner: one(summoners, { fields: [nameChangeLogs.summonerId], references: [summoners.id] }),
}))

export const ghostsRelations = relations(ghosts, ({ one }) => ({
    summoner: one(summoners, { fields: [ghosts.summonerId], references: [summoners.id] }),
}))

export const streamsRelations = relations(streams, ({ one }) => ({
    player: one(players, { fields: [streams.playerId], references: [players.id] }),
}))
