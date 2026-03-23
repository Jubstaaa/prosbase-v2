import { pgTable, serial, varchar, integer, timestamp, boolean, index, uniqueIndex } from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import { players } from './players.ts'

export const streams = pgTable('streams', {
    id: serial('id').primaryKey(),
    username: varchar('username', { length: 255 }).notNull().unique(), // Twitch username
    viewerCount: integer('viewer_count').default(0),
    isOnline: boolean('is_online').default(false),
    playerId: integer('player_id').references(() => players.id, { onDelete: 'cascade' }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at'),
}, (table) => [
    uniqueIndex('streams_player_idx').on(table.playerId),
    index('streams_online_idx').on(table.isOnline),
])

export const streamsRelations = relations(streams, ({ one }) => ({
    player: one(players, { fields: [streams.playerId], references: [players.id] }),
}))
