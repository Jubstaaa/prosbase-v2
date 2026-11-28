import {
    index,
    pgTable,
    serial,
    text,
    timestamp,
    varchar,
} from 'drizzle-orm/pg-core'

export const PROFILE_REQUEST_STATUSES = ['pending', 'done', 'rejected'] as const
export type ProfileRequestStatus = (typeof PROFILE_REQUEST_STATUSES)[number]

export const profileRequests = pgTable(
    'profile_requests',
    {
        createdAt: timestamp('created_at').defaultNow().notNull(),
        discord: varchar('discord', { length: 64 }),
        ghostName: varchar('ghost_name', { length: 64 }),
        id: serial('id').primaryKey(),
        note: text('note'),
        role: varchar('role', { length: 16 }),
        rosterName: varchar('roster_name', { length: 64 }).notNull(),
        socialLinks: text('social_links'),
        status: varchar('status', { length: 16 })
            .$type<ProfileRequestStatus>()
            .default('pending')
            .notNull(),
    },
    table => [index('profile_requests_status_idx').on(table.status)]
)
