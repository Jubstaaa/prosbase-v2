import { pgTable, serial, varchar, integer, date, timestamp, uniqueIndex, index, primaryKey } from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import { teams } from './teams.ts'
import { countries } from './countries.ts'

export const players = pgTable('players', {
    id: serial('id').primaryKey(),
    realName: varchar('real_name', { length: 255 }),
    rosterName: varchar('roster_name', { length: 255 }),
    slug: varchar('slug', { length: 100 }).notNull(),
    birthdate: date('birthdate'),
    role: varchar('role', { length: 25 }),
    roleType: varchar('role_type', { length: 15 }),
    teamId: integer('team_id').references(() => teams.id),
    photo: varchar('photo', { length: 255 }),
    lolfandomLink: varchar('lolfandom_link', { length: 255 }),
    countryOfBirthId: integer('country_of_birth_id').references(() => countries.id),
    leaguepediaId: integer('leaguepedia_id').unique(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at'),
}, (table) => [
    uniqueIndex('players_slug_idx').on(table.slug),
    index('players_team_idx').on(table.teamId),
    index('players_country_idx').on(table.countryOfBirthId),
    index('players_roster_name_idx').on(table.rosterName),
])

export const playerNationalities = pgTable('player_nationalities', {
    playerId: integer('player_id').references(() => players.id, { onDelete: 'cascade' }).notNull(),
    countryId: integer('country_id').references(() => countries.id).notNull(),
}, (table) => [
    primaryKey({ columns: [table.playerId, table.countryId] }),
])

export const socialMediaLinks = pgTable('social_media_links', {
    id: serial('id').primaryKey(),
    platform: varchar('platform', { length: 255 }).notNull(),
    link: varchar('link', { length: 255 }).notNull(),
    playerId: integer('player_id').references(() => players.id, { onDelete: 'cascade' }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at'),
}, (table) => [
    index('social_player_idx').on(table.playerId),
])

export const playersRelations = relations(players, ({ one, many }) => ({
    team: one(teams, { fields: [players.teamId], references: [teams.id] }),
    countryOfBirth: one(countries, { fields: [players.countryOfBirthId], references: [countries.id] }),
    socialMediaLinks: many(socialMediaLinks),
    nationalities: many(playerNationalities),
}))

export const playerNationalitiesRelations = relations(playerNationalities, ({ one }) => ({
    player: one(players, { fields: [playerNationalities.playerId], references: [players.id] }),
    country: one(countries, { fields: [playerNationalities.countryId], references: [countries.id] }),
}))

export const socialMediaLinksRelations = relations(socialMediaLinks, ({ one }) => ({
    player: one(players, { fields: [socialMediaLinks.playerId], references: [players.id] }),
}))
