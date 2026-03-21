import { pgTable, serial, varchar, char, boolean } from 'drizzle-orm/pg-core'

export const countries = pgTable('countries', {
    id: serial('id').primaryKey(),
    code: char('code', { length: 2 }).notNull(),
    name: varchar('name', { length: 255 }).notNull(),
    fullName: varchar('full_name', { length: 255 }).notNull(),
    continentCode: char('continent_code', { length: 2 }).notNull(),
    status: boolean('status').default(true).notNull(),
})
