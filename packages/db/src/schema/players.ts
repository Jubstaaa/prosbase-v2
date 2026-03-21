import { pgTable, varchar, integer, date, timestamp, uniqueIndex, index, char } from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import { teams } from './teams.ts'
import { socialMediaLinks } from './users.ts'

export const players = pgTable('players', {
    id: integer('id').primaryKey(), // Leaguepedia ID
    realName: varchar('real_name', { length: 255 }),
    rosterName: varchar('roster_name', { length: 255 }),
    slug: varchar('slug', { length: 100 }).notNull(),
    birthdate: date('birthdate'),
    role: varchar('role', { length: 25 }),
    teamId: integer('team_id').references(() => teams.id),
    photo: varchar('photo', { length: 255 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at'),
}, (table) => [
    uniqueIndex('players_slug_idx').on(table.slug),
    index('players_team_idx').on(table.teamId),
    index('players_roster_name_idx').on(table.rosterName),
])

export const playerNationalities = pgTable('player_nationalities', {
    playerId: integer('player_id').references(() => players.id, { onDelete: 'cascade' }).notNull(),
    countryCode: char('country_code', { length: 2 }).notNull(),
}, (table) => [
    index('player_nationalities_player_idx').on(table.playerId),
    index('player_nationalities_code_idx').on(table.countryCode),
])

export const playersRelations = relations(players, ({ one, many }) => ({
    team: one(teams, { fields: [players.teamId], references: [teams.id] }),
    socialMediaLinks: many(socialMediaLinks),
    nationalities: many(playerNationalities),
}))

export const playerNationalitiesRelations = relations(playerNationalities, ({ one }) => ({
    player: one(players, { fields: [playerNationalities.playerId], references: [players.id] }),
}))
