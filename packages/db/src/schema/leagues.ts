import { pgTable, serial, varchar, timestamp, uniqueIndex, index, integer, boolean } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { teams } from './teams.ts'

export const leagues = pgTable('leagues', {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull().unique(),
    shortName: varchar('short_name', { length: 50 }),
    slug: varchar('slug', { length: 100 }).notNull(),
    regionCode: varchar('region_code', { length: 10 }),
    level: varchar('level', { length: 25 }),
    isOfficial: boolean('is_official').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at'),
}, (table) => [
    uniqueIndex('leagues_name_idx').on(table.name),
    index('leagues_name_trgm_idx').using('gin', sql`${table.name} gin_trgm_ops`),
    index('leagues_short_name_trgm_idx').using('gin', sql`${table.shortName} gin_trgm_ops`),
])

export const teamLeagues = pgTable('team_leagues', {
    teamId: integer('team_id').references(() => teams.id, { onDelete: 'cascade' }).notNull(),
    leagueId: integer('league_id').references(() => leagues.id, { onDelete: 'cascade' }).notNull(),
}, (table) => [
    uniqueIndex('team_league_idx').on(table.teamId, table.leagueId),
])
