import { pgTable, serial, varchar, integer, timestamp, uniqueIndex, index } from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import { players } from './players.ts'

export const summoners = pgTable('summoners', {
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
}, (table) => [
    uniqueIndex('summoners_riot_id_idx').on(table.gameName, table.tagLine, table.region),
    index('summoners_player_idx').on(table.playerId),
    index('summoners_region_idx').on(table.region),
])

export const summonersRelations = relations(summoners, ({ one }) => ({
    player: one(players, { fields: [summoners.playerId], references: [players.id] }),
}))
