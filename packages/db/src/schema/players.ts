import { pgTable, serial, varchar, integer, date, timestamp, uniqueIndex, index, char, boolean } from 'drizzle-orm/pg-core'
import { relations, sql } from 'drizzle-orm'
import { teams } from './teams.ts'

export const players = pgTable(
    'players',
    {
        id: integer('id').primaryKey(),
        source: varchar('source', { length: 20 }).default('fandom').notNull(),
        realName: varchar('real_name', { length: 255 }),
        rosterName: varchar('roster_name', { length: 255 }),
        slug: varchar('slug', { length: 100 }).notNull(),
        birthdate: date('birthdate'),
        deathdate: date('deathdate'),
        role: varchar('role', { length: 25 }),
        teamId: integer('team_id').references(() => teams.id),
        photo: varchar('photo', { length: 512 }),
        isRetired: boolean('is_retired').default(false).notNull(),
        // Sort key from peakScore(); the readable peak is in the peak_* columns below.
        peakLp: integer('peak_lp').default(0).notNull(),
        peakRank: varchar('peak_rank', { length: 50 }),
        peakLeaguePoints: integer('peak_league_points'),
        peakRegion: varchar('peak_region', { length: 10 }),
        peakSplitId: integer('peak_split_id'),
        womenLeague: boolean('women_league'),
        createdAt: timestamp('created_at').defaultNow().notNull(),
        updatedAt: timestamp('updated_at'),
    },
    (table) => [
        uniqueIndex('players_slug_idx').on(table.slug),
        index('players_slug_lower_idx').on(sql`lower(${table.slug})`),
        index('players_source_idx').on(table.source),
        index('players_team_idx').on(table.teamId),
        index('players_roster_name_idx').on(table.rosterName),
        index('players_peak_lp_idx').on(table.peakLp),
        index('players_roster_name_trgm_idx').using('gin', sql`${table.rosterName} gin_trgm_ops`),
        index('players_real_name_trgm_idx').using('gin', sql`${table.realName} gin_trgm_ops`),
    ],
)

export const playerNationalities = pgTable(
    'player_nationalities',
    {
        playerId: integer('player_id')
            .references(() => players.id, { onDelete: 'cascade' })
            .notNull(),
        countryCode: char('country_code', { length: 2 }).notNull(),
    },
    (table) => [
        uniqueIndex('player_nationalities_unique_idx').on(table.playerId, table.countryCode),
        index('player_nationalities_code_idx').on(table.countryCode),
    ],
)

export const playerSocialLinks = pgTable(
    'player_social_links',
    {
        id: serial('id').primaryKey(),
        playerId: integer('player_id')
            .references(() => players.id, { onDelete: 'cascade' })
            .notNull(),
        platform: varchar('platform', { length: 50 }).notNull(),
        link: varchar('link', { length: 512 }).notNull(),
        createdAt: timestamp('created_at').defaultNow().notNull(),
    },
    (table) => [
        index('player_social_player_idx').on(table.playerId),
        uniqueIndex('player_social_unique_idx').on(table.playerId, table.platform),
    ],
)

export const playerPentakillVideos = pgTable(
    'player_pentakill_videos',
    {
        id: serial('id').primaryKey(),
        playerId: integer('player_id')
            .references(() => players.id, { onDelete: 'cascade' })
            .notNull(),
        championId: integer('champion_id').notNull(),
        url: varchar('url', { length: 512 }).notNull(),
        createdAt: timestamp('created_at').defaultNow().notNull(),
        updatedAt: timestamp('updated_at'),
    },
    (table) => [
        index('player_pentakill_videos_player_idx').on(table.playerId),
        index('player_pentakill_videos_champion_idx').on(table.championId),
        uniqueIndex('player_pentakill_videos_unique_idx').on(table.playerId, table.championId, table.url),
    ],
)

export const playersRelations = relations(players, ({ one, many }) => ({
    team: one(teams, { fields: [players.teamId], references: [teams.id] }),
    socialLinks: many(playerSocialLinks),
    nationalities: many(playerNationalities),
    pentakillVideos: many(playerPentakillVideos),
}))

export const playerNationalitiesRelations = relations(playerNationalities, ({ one }) => ({
    player: one(players, { fields: [playerNationalities.playerId], references: [players.id] }),
}))

export const playerSocialLinksRelations = relations(playerSocialLinks, ({ one }) => ({
    player: one(players, { fields: [playerSocialLinks.playerId], references: [players.id] }),
}))

export const playerPentakillVideosRelations = relations(playerPentakillVideos, ({ one }) => ({
    player: one(players, { fields: [playerPentakillVideos.playerId], references: [players.id] }),
}))
