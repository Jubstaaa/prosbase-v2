import { pgTable, varchar, integer, timestamp } from 'drizzle-orm/pg-core'

export const ranks = pgTable('ranks', {
    id: varchar('id', { length: 50 }).primaryKey(),
    name: varchar('name', { length: 50 }),
    order: integer('order'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at'),
})
