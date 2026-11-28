import { relations, sql } from 'drizzle-orm'
import {
    boolean,
    char,
    date,
    index,
    integer,
    pgTable,
    serial,
    timestamp,
    uniqueIndex,
    varchar,
} from 'drizzle-orm/pg-core'

import { teams } from './teams.ts'

export const players = pgTable(
    'players',
    {
        birthdate: date('birthdate'),
        createdAt: timestamp('created_at').defaultNow().notNull(),
        deathdate: date('deathdate'),
        id: integer('id').primaryKey(),
        isRetired: boolean('is_retired').default(false).notNull(),
        peakLeaguePoints: integer('peak_league_points'),

        peakLp: integer('peak_lp').default(0).notNull(),
        peakRank: varchar('peak_rank', { length: 50 }),
        peakRegion: varchar('peak_region', { length: 10 }),
        peakSplitId: integer('peak_split_id'),
        photo: varchar('photo', { length: 512 }),
        realName: varchar('real_name', { length: 255 }),
        role: varchar('role', { length: 25 }),
        rosterName: varchar('roster_name', { length: 255 }),
        slug: varchar('slug', { length: 100 }).notNull(),
        source: varchar('source', { length: 20 }).default('fandom').notNull(),
        teamId: integer('team_id').references(() => teams.id),
        updatedAt: timestamp('updated_at'),
        womenLeague: boolean('women_league'),
    },
    table => [
        uniqueIndex('players_slug_idx').on(table.slug),
        index('players_slug_lower_idx').on(sql`lower(${table.slug})`),
        index('players_source_idx').on(table.source),
        index('players_team_idx').on(table.teamId),
        index('players_roster_name_idx').on(table.rosterName),
        index('players_peak_lp_idx').on(table.peakLp),
        index('players_roster_name_trgm_idx').using(
            'gin',
            table.rosterName.op('gin_trgm_ops')
        ),
        index('players_real_name_trgm_idx').using(
            'gin',
            table.realName.op('gin_trgm_ops')
        ),
    ]
)

export const playerNationalities = pgTable(
    'player_nationalities',
    {
        countryCode: char('country_code', { length: 2 }).notNull(),
        playerId: integer('player_id')
            .references(() => players.id, { onDelete: 'cascade' })
            .notNull(),
    },
    table => [
        uniqueIndex('player_nationalities_unique_idx').on(
            table.playerId,
            table.countryCode
        ),
        index('player_nationalities_code_idx').on(table.countryCode),
    ]
)

export const playerSocialLinks = pgTable(
    'player_social_links',
    {
        createdAt: timestamp('created_at').defaultNow().notNull(),
        id: serial('id').primaryKey(),
        link: varchar('link', { length: 512 }).notNull(),
        platform: varchar('platform', { length: 50 }).notNull(),
        playerId: integer('player_id')
            .references(() => players.id, { onDelete: 'cascade' })
            .notNull(),
    },
    table => [
        index('player_social_player_idx').on(table.playerId),
        uniqueIndex('player_social_unique_idx').on(
            table.playerId,
            table.platform
        ),
    ]
)

export const playerPentakillVideos = pgTable(
    'player_pentakill_videos',
    {
        championId: integer('champion_id').notNull(),
        createdAt: timestamp('created_at').defaultNow().notNull(),
        id: serial('id').primaryKey(),
        playerId: integer('player_id')
            .references(() => players.id, { onDelete: 'cascade' })
            .notNull(),
        updatedAt: timestamp('updated_at'),
        url: varchar('url', { length: 512 }).notNull(),
    },
    table => [
        index('player_pentakill_videos_player_idx').on(table.playerId),
        index('player_pentakill_videos_champion_idx').on(table.championId),
        uniqueIndex('player_pentakill_videos_unique_idx').on(
            table.playerId,
            table.championId,
            table.url
        ),
    ]
)

export const playersRelations = relations(players, ({ many, one }) => ({
    nationalities: many(playerNationalities),
    pentakillVideos: many(playerPentakillVideos),
    socialLinks: many(playerSocialLinks),
    team: one(teams, { fields: [players.teamId], references: [teams.id] }),
}))

export const playerNationalitiesRelations = relations(
    playerNationalities,
    ({ one }) => ({
        player: one(players, {
            fields: [playerNationalities.playerId],
            references: [players.id],
        }),
    })
)

export const playerSocialLinksRelations = relations(
    playerSocialLinks,
    ({ one }) => ({
        player: one(players, {
            fields: [playerSocialLinks.playerId],
            references: [players.id],
        }),
    })
)

export const playerPentakillVideosRelations = relations(
    playerPentakillVideos,
    ({ one }) => ({
        player: one(players, {
            fields: [playerPentakillVideos.playerId],
            references: [players.id],
        }),
    })
)
