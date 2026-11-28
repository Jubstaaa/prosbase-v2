import {
    boolean,
    index,
    pgTable,
    serial,
    timestamp,
    varchar,
} from 'drizzle-orm/pg-core'

export const leagues = pgTable(
    'leagues',
    {
        createdAt: timestamp('created_at').defaultNow().notNull(),
        id: serial('id').primaryKey(),
        isOfficial: boolean('is_official').default(false).notNull(),
        level: varchar('level', { length: 25 }),
        name: varchar('name', { length: 255 }).notNull().unique(),
        regionCode: varchar('region_code', { length: 10 }),
        shortName: varchar('short_name', { length: 50 }),
        slug: varchar('slug', { length: 100 }).notNull(),
        updatedAt: timestamp('updated_at'),
    },
    table => [
        index('leagues_name_trgm_idx').using(
            'gin',
            table.name.op('gin_trgm_ops')
        ),
        index('leagues_short_name_trgm_idx').using(
            'gin',
            table.shortName.op('gin_trgm_ops')
        ),
    ]
)
