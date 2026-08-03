import { pgTable, serial, varchar, integer, timestamp, uniqueIndex, index, boolean } from 'drizzle-orm/pg-core'
import { relations, sql } from 'drizzle-orm'
import { teamLeagues } from './leagues.ts'

export const teams = pgTable('teams', {
    id: integer('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    shortName: varchar('short_name', { length: 50 }),
    slug: varchar('slug', { length: 100 }).notNull(),
    logo: varchar('logo', { length: 512 }),
    regionCode: varchar('region_code', { length: 10 }),
    isDisbanded: boolean('is_disbanded').default(false).notNull(),
    isRenamed: boolean('is_renamed').default(false).notNull(),
    hasOrganization: boolean('has_organization').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at'),
}, (table) => [
    uniqueIndex('teams_slug_idx').on(table.slug),
    index('teams_region_idx').on(table.regionCode),
    index('teams_name_trgm_idx').using('gin', sql`${table.name} gin_trgm_ops`),
    index('teams_short_name_trgm_idx').using('gin', sql`${table.shortName} gin_trgm_ops`),
])

export const teamSocialLinks = pgTable('team_social_links', {
    id: serial('id').primaryKey(),
    teamId: integer('team_id').references(() => teams.id, { onDelete: 'cascade' }).notNull(),
    platform: varchar('platform', { length: 50 }).notNull(),
    link: varchar('link', { length: 512 }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
    index('team_social_team_idx').on(table.teamId),
    uniqueIndex('team_social_unique_idx').on(table.teamId, table.platform),
])

export const teamsRelations = relations(teams, ({ many }) => ({
    leagues: many(teamLeagues),
    socialLinks: many(teamSocialLinks),
}))

export const teamSocialLinksRelations = relations(teamSocialLinks, ({ one }) => ({
    team: one(teams, { fields: [teamSocialLinks.teamId], references: [teams.id] }),
}))
