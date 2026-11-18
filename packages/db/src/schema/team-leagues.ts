import { pgTable, integer, uniqueIndex } from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import { leagues } from './leagues.ts'
import { teams, teamSocialLinks } from './teams.ts'

export const teamLeagues = pgTable(
    'team_leagues',
    {
        teamId: integer('team_id')
            .references(() => teams.id, { onDelete: 'cascade' })
            .notNull(),
        leagueId: integer('league_id')
            .references(() => leagues.id, { onDelete: 'cascade' })
            .notNull(),
    },
    (table) => [uniqueIndex('team_league_idx').on(table.teamId, table.leagueId)],
)

export const teamsRelations = relations(teams, ({ many }) => ({
    leagues: many(teamLeagues),
    socialLinks: many(teamSocialLinks),
}))
