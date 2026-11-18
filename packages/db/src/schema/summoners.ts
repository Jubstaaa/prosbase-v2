import { pgTable, serial, varchar, integer, timestamp, index } from 'drizzle-orm/pg-core'
import { relations, sql } from 'drizzle-orm'
import { players } from './players.ts'

export const summoners = pgTable(
    'summoners',
    {
        id: varchar('id', { length: 100 }).primaryKey(), // This stores the PUUID
        gameName: varchar('game_name', { length: 255 }).notNull(),
        tagLine: varchar('tag_line', { length: 20 }).notNull(),
        profileIcon: integer('profile_icon'),
        summonerLevel: integer('summoner_level'),
        playerId: integer('player_id').references(() => players.id, { onDelete: 'set null' }),
        region: varchar('region', { length: 10 }).notNull(), // EUW, KR, TR etc.
        rank: varchar('rank', { length: 50 }), // CHALLENGER I, MASTER I etc.
        leaguePoints: integer('league_points').default(0),
        wins: integer('wins').default(0),
        losses: integer('losses').default(0),
        peakedLp: integer('peaked_lp').default(0),
        peakedRank: varchar('peaked_rank', { length: 50 }),
        createdAt: timestamp('created_at').defaultNow().notNull(),
        updatedAt: timestamp('updated_at'),
        identityCheckedAt: timestamp('identity_checked_at'),
    },
    (table) => [
        // Not unique: Riot IDs are released and reused, so a row we have not re-checked yet
        // can still hold the name another puuid owns now. The puuid (id) is the identity.
        index('summoners_riot_id_idx').on(table.gameName, table.tagLine, table.region),
        index('summoners_player_idx').on(table.playerId),
        index('summoners_region_idx').on(table.region),
        index('summoners_updated_at_idx').on(table.updatedAt),
        // Riot ID search: measured 120ms for a similarity scan over 35k rows without this.
        index('summoners_game_name_trgm_idx').using('gin', sql`${table.gameName} gin_trgm_ops`),
    ],
)

export const summonerNameChangeLogs = pgTable(
    'summoner_name_change_logs',
    {
        id: serial('id').primaryKey(),
        summonerId: varchar('summoner_id', { length: 100 })
            .notNull()
            .references(() => summoners.id, { onDelete: 'cascade' }),
        oldGameName: varchar('old_game_name', { length: 255 }).notNull(),
        oldTagLine: varchar('old_tag_line', { length: 20 }).notNull(),
        newGameName: varchar('new_game_name', { length: 255 }).notNull(),
        newTagLine: varchar('new_tag_line', { length: 20 }).notNull(),
        createdAt: timestamp('created_at').defaultNow().notNull(),
    },
    (table) => [
        index('summoner_name_change_logs_summoner_idx').on(table.summonerId),
        index('summoner_name_change_logs_created_idx').on(table.createdAt),
        // Lets a search on a Riot ID someone has since abandoned still find the account.
        index('summoner_name_change_old_name_trgm_idx').using('gin', sql`${table.oldGameName} gin_trgm_ops`),
    ],
)

// Accounts an admin removed. Their match rows are kept (detached), so without this list
// ghost discovery would see a high-elo puuid with no summoner row and add it straight back.
export const deletedSummoners = pgTable('deleted_summoners', {
    puuid: varchar('puuid', { length: 100 }).primaryKey(),
    deletedAt: timestamp('deleted_at').defaultNow().notNull(),
})

export const summonersRelations = relations(summoners, ({ one, many }) => ({
    player: one(players, { fields: [summoners.playerId], references: [players.id] }),
    nameChangeLogs: many(summonerNameChangeLogs),
}))

export const summonerNameChangeLogsRelations = relations(summonerNameChangeLogs, ({ one }) => ({
    summoner: one(summoners, { fields: [summonerNameChangeLogs.summonerId], references: [summoners.id] }),
}))
