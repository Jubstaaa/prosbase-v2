import { pgTable, serial, varchar, integer, text, boolean, timestamp, primaryKey, index } from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import { teamRegions } from './regions.ts'
import { leagues } from './leagues.ts'

export const teams = pgTable('teams', {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }),
    shortName: varchar('short_name', { length: 30 }),
    slug: varchar('slug', { length: 255 }).notNull(),
    teamRegionId: integer('team_region_id').references(() => teamRegions.id),
    teamDescription: text('team_description'),
    logo: varchar('logo', { length: 255 }),
    leaguepediaId: integer('leaguepedia_id').unique(),
    isDisbanded: boolean('is_disbanded').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at'),
}, (table) => [
    index('teams_slug_idx').on(table.slug),
    index('teams_region_idx').on(table.teamRegionId),
])

export const teamLeagues = pgTable('team_leagues', {
    teamId: integer('team_id').references(() => teams.id, { onDelete: 'cascade' }).notNull(),
    leagueId: integer('league_id').references(() => leagues.id).notNull(),
}, (table) => [
    primaryKey({ columns: [table.teamId, table.leagueId] }),
])

export const teamSocialMediaLinks = pgTable('team_social_media_links', {
    id: serial('id').primaryKey(),
    platform: varchar('platform', { length: 255 }).notNull(),
    link: varchar('link', { length: 255 }).notNull(),
    teamId: integer('team_id').references(() => teams.id, { onDelete: 'cascade' }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at'),
}, (table) => [
    index('team_social_team_idx').on(table.teamId),
])

export const teamsRelations = relations(teams, ({ one, many }) => ({
    teamRegion: one(teamRegions, {
        fields: [teams.teamRegionId],
        references: [teamRegions.id],
    }),
    socialMediaLinks: many(teamSocialMediaLinks),
    leagues: many(teamLeagues),
}))

export const teamLeaguesRelations = relations(teamLeagues, ({ one }) => ({
    team: one(teams, { fields: [teamLeagues.teamId], references: [teams.id] }),
    league: one(leagues, { fields: [teamLeagues.leagueId], references: [leagues.id] }),
}))

export const teamSocialMediaLinksRelations = relations(teamSocialMediaLinks, ({ one }) => ({
    team: one(teams, { fields: [teamSocialMediaLinks.teamId], references: [teams.id] }),
}))
