import { db, leagues, teams, teamLeagues, players } from '@prosbase/db'
import { eq } from 'drizzle-orm'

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

async function syncLeagues() {
    console.log('[Esports] Syncing leagues...')
    const data = await fetchEsports('getLeagues')
    const leagueList = data.data.leagues

    let count = 0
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
        count++
    }
    console.log(`[Esports] Synced ${count} leagues`)
}

async function syncTeamsAndPlayers() {
    console.log('[Esports] Syncing teams and players...')
    const data = await fetchEsports('getTeams')
    const teamList = data.data.teams

    const allLeagues = await db.select().from(leagues)
    const leagueMap = new Map(allLeagues.map((l) => [l.name, l.id]))

    let teamCount = 0
    let playerCount = 0
    let skippedTeams = 0

    for (const t of teamList) {
        if (!t.name || t.slug === 'tbd') {
            skippedTeams++
            continue
        }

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
            const roleMap: Record<string, string> = {
                TOP: 'TOP',
                JUNGLE: 'JUNGLE',
                MID: 'MIDDLE',
                BOTTOM: 'BOTTOM',
                SUPPORT: 'UTILITY',
            }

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

    console.log(`[Esports] Synced ${teamCount} teams, ${playerCount} new players (${skippedTeams} teams skipped)`)
}

async function main() {
    console.log('[Esports] Starting esports data sync...')
    await syncLeagues()
    await syncTeamsAndPlayers()
    console.log('[Esports] Done!')
    process.exit(0)
}

main().catch((err) => {
    console.error('[Esports] Error:', err)
    process.exit(1)
})
