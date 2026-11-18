import { pgTable, varchar, integer, boolean, doublePrecision, timestamp, index } from 'drizzle-orm/pg-core'

// Raw per-game esports scoreboard rows synced from Leaguepedia (Cargo: ScoreboardPlayers).
// Aggregated on read into the player Stats tab (per tournament, per champion).
export const scoreboardPlayers = pgTable(
    'scoreboard_players',
    {
        uniqueLine: varchar('unique_line', { length: 255 }).primaryKey(),
        playerId: integer('player_id').notNull(),
        playerLink: varchar('player_link', { length: 255 }).notNull(),
        champion: varchar('champion', { length: 64 }).notNull(),
        role: varchar('role', { length: 32 }),
        kills: integer('kills').default(0).notNull(),
        deaths: integer('deaths').default(0).notNull(),
        assists: integer('assists').default(0).notNull(),
        gold: integer('gold').default(0).notNull(),
        cs: integer('cs').default(0).notNull(),
        damageToChampions: integer('damage_to_champions').default(0).notNull(),
        visionScore: integer('vision_score').default(0).notNull(),
        teamKills: integer('team_kills').default(0).notNull(),
        teamGold: integer('team_gold').default(0).notNull(),
        win: boolean('win').default(false).notNull(),
        team: varchar('team', { length: 255 }),
        overviewPage: varchar('overview_page', { length: 255 }).notNull(),
        tournament: varchar('tournament', { length: 255 }),
        gameLengthMin: doublePrecision('game_length_min'),
        playedAt: timestamp('played_at'),
    },
    (table) => [index('scoreboard_players_player_idx').on(table.playerId), index('scoreboard_players_played_at_idx').on(table.playedAt)],
)
