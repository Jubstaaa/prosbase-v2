import { pgTable, serial, varchar, integer, timestamp } from 'drizzle-orm/pg-core'

export const leagues = pgTable('leagues', {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 50 }),
    slug: varchar('slug', { length: 50 }).notNull(),
    logo: varchar('logo', { length: 255 }),
    order: integer('order').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at'),
})
