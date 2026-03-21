import { pgTable, serial, varchar, integer, timestamp } from 'drizzle-orm/pg-core'

export const summonerRegions = pgTable('summoner_regions', {
    id: serial('id').primaryKey(),
    order: integer('order').default(0).notNull(),
    name: varchar('name', { length: 50 }).notNull(),
    region: varchar('region', { length: 10 }).unique().notNull(),
    code: varchar('code', { length: 10 }).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at'),
})

export const teamRegions = pgTable('team_regions', {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 50 }).notNull(),
    code: varchar('code', { length: 10 }).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at'),
})
