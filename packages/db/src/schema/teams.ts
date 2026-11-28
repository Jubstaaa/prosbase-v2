import { relations } from 'drizzle-orm'
import {
    boolean,
    index,
    integer,
    pgTable,
    serial,
    timestamp,
    uniqueIndex,
    varchar,
} from 'drizzle-orm/pg-core'

export const teams = pgTable(
    'teams',
    {
        createdAt: timestamp('created_at').defaultNow().notNull(),
        hasOrganization: boolean('has_organization').default(false).notNull(),
        id: integer('id').primaryKey(),
        isDisbanded: boolean('is_disbanded').default(false).notNull(),
        isRenamed: boolean('is_renamed').default(false).notNull(),
        logo: varchar('logo', { length: 512 }),
        name: varchar('name', { length: 255 }).notNull(),
        regionCode: varchar('region_code', { length: 10 }),
        shortName: varchar('short_name', { length: 50 }),
        slug: varchar('slug', { length: 100 }).notNull(),
        updatedAt: timestamp('updated_at'),
    },
    table => [
        uniqueIndex('teams_slug_idx').on(table.slug),
        index('teams_region_idx').on(table.regionCode),
        index('teams_name_trgm_idx').using(
            'gin',
            table.name.op('gin_trgm_ops')
        ),
        index('teams_short_name_trgm_idx').using(
            'gin',
            table.shortName.op('gin_trgm_ops')
        ),
    ]
)

export const teamSocialLinks = pgTable(
    'team_social_links',
    {
        createdAt: timestamp('created_at').defaultNow().notNull(),
        id: serial('id').primaryKey(),
        link: varchar('link', { length: 512 }).notNull(),
        platform: varchar('platform', { length: 50 }).notNull(),
        teamId: integer('team_id')
            .references(() => teams.id, { onDelete: 'cascade' })
            .notNull(),
    },
    table => [
        index('team_social_team_idx').on(table.teamId),
        uniqueIndex('team_social_unique_idx').on(table.teamId, table.platform),
    ]
)

export const teamSocialLinksRelations = relations(
    teamSocialLinks,
    ({ one }) => ({
        team: one(teams, {
            fields: [teamSocialLinks.teamId],
            references: [teams.id],
        }),
    })
)
