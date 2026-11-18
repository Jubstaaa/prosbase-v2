import { pgTable, varchar, integer, smallint, real, boolean, timestamp, text, jsonb, serial, primaryKey, index } from 'drizzle-orm/pg-core'

// Finished pro games recorded from the lolesports feed by the esports worker. Ids are
// lolesports ids, not prosbase team ids, so a renamed or unmatched team never blocks a write.
export const esportsGames = pgTable(
    'esports_games',
    {
        gameId: varchar('game_id', { length: 32 }).primaryKey(),
        matchId: varchar('match_id', { length: 32 }).notNull(),
        leagueSlug: varchar('league_slug', { length: 64 }).notNull(),
        blueTeamId: varchar('blue_team_id', { length: 32 }).notNull(),
        redTeamId: varchar('red_team_id', { length: 32 }).notNull(),
        blueTeamCode: varchar('blue_team_code', { length: 16 }).notNull(),
        redTeamCode: varchar('red_team_code', { length: 16 }).notNull(),
        blueWon: boolean('blue_won').notNull(),
        durationMin: real('duration_min').notNull(),
        patch: varchar('patch', { length: 32 }),
        playedAt: timestamp('played_at').notNull(),
        createdAt: timestamp('created_at').defaultNow().notNull(),
    },
    (table) => [index('esports_games_played_at_idx').on(table.playedAt), index('esports_games_match_idx').on(table.matchId)],
)

// One row per game minute with raw per-side totals, so both win-probability training and
// later team statistics read from the same data.
export const esportsGameFrames = pgTable(
    'esports_game_frames',
    {
        gameId: varchar('game_id', { length: 32 })
            .references(() => esportsGames.gameId, { onDelete: 'cascade' })
            .notNull(),
        minute: smallint('minute').notNull(),
        blueGold: integer('blue_gold').notNull(),
        redGold: integer('red_gold').notNull(),
        blueKills: smallint('blue_kills').notNull(),
        redKills: smallint('red_kills').notNull(),
        blueTowers: smallint('blue_towers').notNull(),
        redTowers: smallint('red_towers').notNull(),
        blueInhibitors: smallint('blue_inhibitors').notNull(),
        redInhibitors: smallint('red_inhibitors').notNull(),
        blueBarons: smallint('blue_barons').notNull(),
        redBarons: smallint('red_barons').notNull(),
        blueDragons: text('blue_dragons').array().notNull(),
        redDragons: text('red_dragons').array().notNull(),
    },
    (table) => [primaryKey({ columns: [table.gameId, table.minute] })],
)

export const esportsWinModels = pgTable('esports_win_models', {
    id: serial('id').primaryKey(),
    weights: jsonb('weights').$type<Record<string, number>>().notNull(),
    metrics: jsonb('metrics').$type<object>().notNull(),
    games: integer('games').notNull(),
    trainedAt: timestamp('trained_at').defaultNow().notNull(),
})
