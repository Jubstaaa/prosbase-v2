import {
    boolean,
    index,
    integer,
    jsonb,
    pgTable,
    primaryKey,
    real,
    serial,
    smallint,
    text,
    timestamp,
    varchar,
} from 'drizzle-orm/pg-core'

export const esportsGames = pgTable(
    'esports_games',
    {
        blueTeamCode: varchar('blue_team_code', { length: 16 }).notNull(),
        blueTeamId: varchar('blue_team_id', { length: 32 }).notNull(),
        blueWon: boolean('blue_won').notNull(),
        createdAt: timestamp('created_at').defaultNow().notNull(),
        durationMin: real('duration_min').notNull(),
        gameId: varchar('game_id', { length: 32 }).primaryKey(),
        leagueSlug: varchar('league_slug', { length: 64 }).notNull(),
        matchId: varchar('match_id', { length: 32 }).notNull(),
        patch: varchar('patch', { length: 32 }),
        playedAt: timestamp('played_at').notNull(),
        redTeamCode: varchar('red_team_code', { length: 16 }).notNull(),
        redTeamId: varchar('red_team_id', { length: 32 }).notNull(),
    },
    table => [
        index('esports_games_played_at_idx').on(table.playedAt),
        index('esports_games_match_idx').on(table.matchId),
    ]
)

export const esportsGameFrames = pgTable(
    'esports_game_frames',
    {
        blueBarons: smallint('blue_barons').notNull(),
        blueDragons: text('blue_dragons').array().notNull(),
        blueGold: integer('blue_gold').notNull(),
        blueInhibitors: smallint('blue_inhibitors').notNull(),
        blueKills: smallint('blue_kills').notNull(),
        blueTowers: smallint('blue_towers').notNull(),
        gameId: varchar('game_id', { length: 32 })
            .references(() => esportsGames.gameId, { onDelete: 'cascade' })
            .notNull(),
        minute: smallint('minute').notNull(),
        redBarons: smallint('red_barons').notNull(),
        redDragons: text('red_dragons').array().notNull(),
        redGold: integer('red_gold').notNull(),
        redInhibitors: smallint('red_inhibitors').notNull(),
        redKills: smallint('red_kills').notNull(),
        redTowers: smallint('red_towers').notNull(),
    },
    table => [primaryKey({ columns: [table.gameId, table.minute] })]
)

export const esportsWinModels = pgTable('esports_win_models', {
    games: integer('games').notNull(),
    id: serial('id').primaryKey(),
    metrics: jsonb('metrics').$type<object>().notNull(),
    trainedAt: timestamp('trained_at').defaultNow().notNull(),
    weights: jsonb('weights').$type<Record<string, number>>().notNull(),
})
