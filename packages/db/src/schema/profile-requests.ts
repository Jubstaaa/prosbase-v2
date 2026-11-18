import { pgTable, serial, varchar, text, timestamp, index } from 'drizzle-orm/pg-core'

export const PROFILE_REQUEST_STATUSES = ['pending', 'done', 'rejected'] as const
export type ProfileRequestStatus = (typeof PROFILE_REQUEST_STATUSES)[number]

export const profileRequests = pgTable(
    'profile_requests',
    {
        id: serial('id').primaryKey(),
        ghostName: varchar('ghost_name', { length: 64 }),
        rosterName: varchar('roster_name', { length: 64 }).notNull(),
        role: varchar('role', { length: 16 }),
        discord: varchar('discord', { length: 64 }),
        socialLinks: text('social_links'),
        note: text('note'),
        status: varchar('status', { length: 16 }).$type<ProfileRequestStatus>().default('pending').notNull(),
        createdAt: timestamp('created_at').defaultNow().notNull(),
    },
    (table) => [index('profile_requests_status_idx').on(table.status)],
)
