import { Worker } from 'bullmq'
import { db, leagues, teams, teamLeagues, players } from '@prosbase/db'
import { eq } from 'drizzle-orm'
import { redis } from '../redis.ts'

const API_BASE = 'https://esports-api.lolesports.com/persisted/gw'
const API_KEY = '0TvQnueqKa5mxJntVWt0w4LpLfEkrV1Ta8rQBb9Z'

async function fetchEsports(endpoint: string) {
    const res = await fetch(`${API_BASE}/${endpoint}?hl=en-US`, {
        headers: { 'x-api-key': API_KEY },
    })
    if (!res.ok) throw new Error(`Esports API error: ${res.status}`)
    return res.json()
}

function slugify(name: string): string {
    return name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
}

export const esportsSyncWorker = new Worker(
    'esports-sync',
    async () => {
        console.log('[EsportsSync] Starting sync...')

        const leagueData = await fetchEsports('getLeagues')
        const leagueList = leagueData.data.leagues

        let leagueCount = 0
        for (let i = 0; i < leagueList.length; i++) {
            const l = leagueList[i]
            await db
                .insert(leagues)
                .values({
                    name: l.name,
                    slug: l.slug,
                    logo: l.image,
                    order: i + 1,
                })
                .onConflictDoNothing()
            leagueCount++
        }

        const teamData = await fetchEsports('getTeams')
        const teamList = teamData.data.teams

        const allLeagues = await db.select().from(leagues)
        const leagueMap = new Map(allLeagues.map((l) => [l.name, l.id]))

        const roleMap: Record<string, string> = {
            TOP: 'TOP',
            JUNGLE: 'JUNGLE',
            MID: 'MIDDLE',
            BOTTOM: 'BOTTOM',
            SUPPORT: 'UTILITY',
        }

        let teamCount = 0
        let playerCount = 0

        for (const t of teamList) {
            if (!t.name || t.slug === 'tbd') continue

            const [insertedTeam] = await db
                .insert(teams)
                .values({
                    name: t.name,
                    shortName: t.code || null,
                    slug: t.slug,
                    logo: t.image || null,
                    isDisbanded: t.status === 'archived',
                })
                .onConflictDoNothing()
                .returning({ id: teams.id })

            let teamId: number
            if (insertedTeam) {
                teamId = insertedTeam.id
            } else {
                const [existing] = await db
                    .select({ id: teams.id })
                    .from(teams)
                    .where(eq(teams.slug, t.slug))
                    .limit(1)
                if (!existing) continue
                teamId = existing.id
            }
            teamCount++

            if (t.homeLeague?.name) {
                const leagueId = leagueMap.get(t.homeLeague.name)
                if (leagueId) {
                    await db
                        .insert(teamLeagues)
                        .values({ teamId, leagueId })
                        .onConflictDoNothing()
                }
            }

            if (!t.players || t.players.length === 0) continue

            for (const p of t.players) {
                if (!p.summonerName) continue

                const playerSlug = slugify(p.summonerName)
                if (!playerSlug) continue

                const role = p.role?.toUpperCase() || null

                const [inserted] = await db
                    .insert(players)
                    .values({
                        rosterName: p.summonerName,
                        realName: [p.firstName, p.lastName].filter(Boolean).join(' ') || null,
                        slug: playerSlug,
                        role: roleMap[role ?? ''] ?? role,
                        photo: p.image || null,
                        teamId,
                    })
                    .onConflictDoNothing()
                    .returning({ id: players.id })

                if (inserted) {
                    playerCount++
                } else {
                    await db
                        .update(players)
                        .set({
                            teamId,
                            photo: p.image || undefined,
                            role: roleMap[role ?? ''] ?? role ?? undefined,
                        })
                        .where(eq(players.slug, playerSlug))
                }
            }
        }

        console.log(`[EsportsSync] ${leagueCount} leagues, ${teamCount} teams, ${playerCount} new players`)
    },
    { connection: redis, concurrency: 1 },
)
