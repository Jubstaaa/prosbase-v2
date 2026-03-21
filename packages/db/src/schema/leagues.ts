import { pgTable, varchar, timestamp, uniqueIndex, integer } from 'drizzle-orm/pg-core'
import { teams } from './teams.ts'

export const leagues = pgTable('leagues', {
    id: integer('id').primaryKey(), // Leaguepedia ID
    name: varchar('name', { length: 255 }).notNull().unique(),
    shortName: varchar('short_name', { length: 50 }),
    slug: varchar('slug', { length: 100 }).notNull(),
    logo: varchar('logo', { length: 255 }),
    regionCode: varchar('region_code', { length: 10 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at'),
}, (table) => [
    uniqueIndex('leagues_name_idx').on(table.name),
])

export const teamLeagues = pgTable('team_leagues', {
    teamId: integer('team_id').references(() => teams.id, { onDelete: 'cascade' }).notNull(),
    leagueId: integer('league_id').references(() => leagues.id, { onDelete: 'cascade' }).notNull(),
}, (table) => [
    uniqueIndex('team_league_idx').on(table.teamId, table.leagueId),
])
