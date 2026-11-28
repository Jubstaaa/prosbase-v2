import {
    boolean,
    doublePrecision,
    index,
    integer,
    pgTable,
    timestamp,
    varchar,
} from 'drizzle-orm/pg-core'

export const scoreboardPlayers = pgTable(
    'scoreboard_players',
    {
        assists: integer('assists').default(0).notNull(),
        champion: varchar('champion', { length: 64 }).notNull(),
        cs: integer('cs').default(0).notNull(),
        damageToChampions: integer('damage_to_champions').default(0).notNull(),
        deaths: integer('deaths').default(0).notNull(),
        gameLengthMin: doublePrecision('game_length_min'),
        gold: integer('gold').default(0).notNull(),
        kills: integer('kills').default(0).notNull(),
        overviewPage: varchar('overview_page', { length: 255 }).notNull(),
        playedAt: timestamp('played_at'),
        playerId: integer('player_id').notNull(),
        playerLink: varchar('player_link', { length: 255 }).notNull(),
        role: varchar('role', { length: 32 }),
        team: varchar('team', { length: 255 }),
        teamGold: integer('team_gold').default(0).notNull(),
        teamKills: integer('team_kills').default(0).notNull(),
        tournament: varchar('tournament', { length: 255 }),
        uniqueLine: varchar('unique_line', { length: 255 }).primaryKey(),
        visionScore: integer('vision_score').default(0).notNull(),
        win: boolean('win').default(false).notNull(),
    },
    table => [
        index('scoreboard_players_player_idx').on(table.playerId),
        index('scoreboard_players_played_at_idx').on(table.playedAt),
    ]
)
