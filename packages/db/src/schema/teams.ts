import { pgTable, varchar, integer, timestamp, uniqueIndex, index, boolean } from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import { teamLeagues } from './leagues.ts'

export const teams = pgTable('teams', {
    id: integer('id').primaryKey(), // Leaguepedia ID
    name: varchar('name', { length: 255 }).notNull(),
    shortName: varchar('short_name', { length: 50 }),
    slug: varchar('slug', { length: 100 }).notNull(),
    logo: varchar('logo', { length: 255 }),
    regionCode: varchar('region_code', { length: 10 }),
    isDisbanded: boolean('is_disbanded').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at'),
}, (table) => [
    uniqueIndex('teams_slug_idx').on(table.slug),
    index('teams_region_idx').on(table.regionCode),
])

export const teamsRelations = relations(teams, ({ many }) => ({
    leagues: many(teamLeagues),
}))
