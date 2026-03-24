import { Hono } from 'hono'
import { setCookie, deleteCookie, getCookie } from 'hono/cookie'
import { createToken, getAdminPassword, verifyToken } from '../middleware/auth.ts'
import { adminAuth } from '../middleware/auth.ts'
import { db } from '@prosbase/db'
import { summoners, players, matchInfo } from '@prosbase/db/schema'
import { eq, isNull, like, desc, sql, and, gte, ilike } from 'drizzle-orm'
import { getAccountByRiotId, getSummonerByPuuid, getLeagueEntriesByPuuid } from '@prosbase/riot-api'

export const adminRoute = new Hono()

adminRoute.post('/login', async (c) => {
    const body = await c.req.json<{ password: string }>()

    if (body.password !== getAdminPassword()) {
        return c.json({ error: 'Invalid password' }, 401)
    }

    const token = await createToken()

    setCookie(c, 'admin_token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'Lax',
        maxAge: 7 * 24 * 60 * 60,
        path: '/',
    })

    return c.json({ success: true })
})

adminRoute.post('/logout', (c) => {
    deleteCookie(c, 'admin_token', { path: '/' })
    return c.json({ success: true })
})

adminRoute.get('/me', async (c) => {
    const token = getCookie(c, 'admin_token')

    if (!token) {
        return c.json({ authenticated: false })
    }

    const isValid = await verifyToken(token)
    return c.json({ authenticated: isValid })
})

adminRoute.post('/summoners/fetch', adminAuth, async (c) => {
    const body = await c.req.json<{ gameName: string; tagLine: string; region: string }>()
    const { gameName, tagLine, region } = body

    if (!gameName || !tagLine || !region) {
        return c.json({ error: 'gameName, tagLine and region are required' }, 400)
    }

    try {
        const account = await getAccountByRiotId(gameName, tagLine, region)
        const summoner = await getSummonerByPuuid(account.puuid, region)
        const leagueEntries = await getLeagueEntriesByPuuid(account.puuid, region)

        const soloQueue = leagueEntries.find(e => e.queueType === 'RANKED_SOLO_5x5')

        return c.json({
            puuid: account.puuid,
            gameName: account.gameName,
            tagLine: account.tagLine,
            profileIcon: summoner.profileIconId,
            summonerLevel: summoner.summonerLevel,
            region: region.toUpperCase(),
            rank: soloQueue ? `${soloQueue.tier} ${soloQueue.rank}` : null,
            leaguePoints: soloQueue?.leaguePoints ?? 0,
            wins: soloQueue?.wins ?? 0,
            losses: soloQueue?.losses ?? 0,
        })
    } catch (error) {
        console.error('[Admin] Fetch summoner error:', error)
        return c.json({ error: 'Summoner not found or API error' }, 404)
    }
})

adminRoute.post('/summoners', adminAuth, async (c) => {
    const body = await c.req.json()

    const existing = await db.query.summoners.findFirst({
        where: eq(summoners.id, body.puuid),
    })

    if (existing) {
        return c.json({ error: 'Summoner already exists', summoner: existing }, 409)
    }

    const [newSummoner] = await db.insert(summoners).values({
        id: body.puuid,
        gameName: body.gameName,
        tagLine: body.tagLine,
        profileIcon: body.profileIcon,
        summonerLevel: body.summonerLevel,
        region: body.region,
        rank: body.rank,
        leaguePoints: body.leaguePoints,
        wins: body.wins,
        losses: body.losses,
        peakedLp: body.leaguePoints,
        peakedRank: body.rank,
    }).returning()

    return c.json(newSummoner, 201)
})

adminRoute.get('/summoners', adminAuth, async (c) => {
    const page = parseInt(c.req.query('page') ?? '1')
    const limit = parseInt(c.req.query('limit') ?? '50')
    const search = c.req.query('search')
    const unassigned = c.req.query('unassigned') === 'true'

    const offset = (page - 1) * limit

    const conditions = []

    if (unassigned) {
        conditions.push(isNull(summoners.playerId))
    }

    if (search && search !== 'undefined' && search !== 'null') {
        conditions.push(like(summoners.gameName, `%${search}%`))
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    const [data, countResult] = await Promise.all([
        db.query.summoners.findMany({
            where: whereClause,
            with: { player: true },
            limit,
            offset,
            orderBy: [desc(summoners.leaguePoints)],
        }),
        db.select({ count: sql<number>`count(*)` }).from(summoners).where(whereClause),
    ])

    return c.json({
        data,
        pagination: {
            page,
            limit,
            total: Number(countResult[0]?.count ?? 0),
            totalPages: Math.ceil(Number(countResult[0]?.count ?? 0) / limit),
        },
    })
})

adminRoute.patch('/summoners/:id', adminAuth, async (c) => {
    const id = c.req.param('id')
    const body = await c.req.json<{ playerId: number | null }>()

    const [updated] = await db.update(summoners)
        .set({ playerId: body.playerId, updatedAt: new Date() })
        .where(eq(summoners.id, id))
        .returning()

    if (!updated) {
        return c.json({ error: 'Summoner not found' }, 404)
    }

    return c.json(updated)
})

adminRoute.delete('/summoners/:id', adminAuth, async (c) => {
    const id = c.req.param('id')

    await db.delete(summoners).where(eq(summoners.id, id))

    return c.json({ success: true })
})

adminRoute.get('/players', adminAuth, async (c) => {
    const search = c.req.query('search')
    const limit = parseInt(c.req.query('limit') ?? '50')

    let whereClause = undefined

    if (search) {
        whereClause = like(players.rosterName, `%${search}%`)
    }

    const data = await db.query.players.findMany({
        where: whereClause,
        columns: {
            id: true,
            rosterName: true,
            photo: true,
            slug: true,
        },
        with: {
            team: {
                columns: { name: true, logo: true },
            },
        },
        limit,
    })

    return c.json(data)
})

adminRoute.get('/pentakills', adminAuth, async (c) => {
    const page = parseInt(c.req.query('page') ?? '1')
    const limit = parseInt(c.req.query('limit') ?? '50')
    const offset = (page - 1) * limit
    const search = c.req.query('search')

    try {
        const conditions = [gte(matchInfo.pentaKills, 1)]
        if (search) {
            conditions.push(ilike(summoners.gameName, `%${search}%`))
        }

        const whereClause = and(...conditions)

        const [rows, [{ total }]] = await Promise.all([
            db
                .select({
                    summonerId: matchInfo.summonerId,
                    kills: matchInfo.kills,
                    assists: matchInfo.assists,
                    deaths: matchInfo.deaths,
                    pentaKills: matchInfo.pentaKills,
                    championId: matchInfo.championId,
                    createdAt: matchInfo.createdAt,
                    summonerGameName: summoners.gameName,
                    summonerTagLine: summoners.tagLine,
                    playerRosterName: players.rosterName,
                    playerPhoto: players.photo,
                    playerSlug: players.slug,
                })
                .from(matchInfo)
                .innerJoin(summoners, eq(matchInfo.summonerId, summoners.id))
                .leftJoin(players, eq(summoners.playerId, players.id))
                .where(whereClause)
                .orderBy(desc(matchInfo.createdAt))
                .limit(limit)
                .offset(offset),
            db
                .select({ total: sql<number>`count(*)` })
                .from(matchInfo)
                .innerJoin(summoners, eq(matchInfo.summonerId, summoners.id))
                .leftJoin(players, eq(summoners.playerId, players.id))
                .where(whereClause),
        ])

        return c.json({
            data: rows,
            pagination: {
                page,
                limit,
                total: Number(total),
                totalPages: Math.ceil(Number(total) / limit),
            },
        })
    } catch (error) {
        console.error('[Admin] Pentakills error:', error)
        return c.json({ error: 'Failed to fetch pentakills' }, 500)
    }
})
