import { pgTable, serial, varchar, integer, timestamp, index, uniqueIndex } from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import { players } from './players.ts'
import { teams } from './teams.ts'

export const users = pgTable('users', {
    id: serial('id').primaryKey(),
    email: varchar('email', { length: 255 }).notNull().unique(),
    clerkId: varchar('clerk_id', { length: 255 }).notNull().unique(),
    username: varchar('username', { length: 255 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at'),
})

export const socialMediaLinks = pgTable('social_media_links', {
    id: serial('id').primaryKey(),
    platform: varchar('platform', { length: 50 }).notNull(),
    link: varchar('link', { length: 255 }).notNull(),
    playerId: integer('player_id').references(() => players.id, { onDelete: 'cascade' }),
    teamId: integer('team_id').references(() => teams.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
    index('social_player_idx').on(table.playerId),
    index('social_team_idx').on(table.teamId),
])

export const socialMediaLinksRelations = relations(socialMediaLinks, ({ one }) => ({
    player: one(players, { fields: [socialMediaLinks.playerId], references: [players.id] }),
    team: one(teams, { fields: [socialMediaLinks.teamId], references: [teams.id] }),
}))
