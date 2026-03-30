import { Hono } from 'hono'
import { setCookie, deleteCookie, getCookie } from 'hono/cookie'
import type { Context } from 'hono'
import { createToken, getAdminPassword, verifyToken } from '../middleware/auth.ts'
import { adminAuth } from '../middleware/auth.ts'
import { invalidatePattern } from '../middleware/cache.ts'
import { db } from '@prosbase/db'
import { summoners, players, matchInfo, playerPentakillVideos, seasons, splits, splitRegionWindows } from '@prosbase/db/schema'
import { eq, isNull, like, desc, sql, and, gte, ilike, asc, ne } from 'drizzle-orm'
import { getAccountByRiotId, getSummonerByPuuid, getLeagueEntriesByPuuid } from '@prosbase/riot-api'

function safeParseInt(value: string | undefined, fallback: number): number {
    const parsed = parseInt(value ?? String(fallback))
    return Number.isNaN(parsed) ? fallback : parsed
}

function safeNumber(value: string | undefined, fallback: number): number {
    const parsed = Number(value)
    return Number.isNaN(parsed) || parsed <= 0 ? fallback : parsed
}

async function parseJsonBody<T>(c: Context): Promise<T | null> {
    try {
        return await c.req.json<T>()
    } catch {
        return null
    }
}

export const adminRoute = new Hono()

adminRoute.post('/login', async (c) => {
    const body = await parseJsonBody<{ password: string }>(c)
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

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
    const body = await parseJsonBody<{ gameName: string; tagLine: string; region: string }>(c)
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400)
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
    const body = await parseJsonBody<any>(c)
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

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

    await Promise.all([invalidatePattern('cache:*leaderboard*'), invalidatePattern('cache:*players*'), invalidatePattern('live:*')])
    return c.json(newSummoner, 201)
})

adminRoute.get('/summoners', adminAuth, async (c) => {
    const page = safeParseInt(c.req.query('page'), 1)
    const limit = Math.min(200, safeParseInt(c.req.query('limit'), 50))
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
    const id = c.req.param('id')!
    const body = await parseJsonBody<{ playerId: number | null }>(c)
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

    const [updated] = await db.update(summoners)
        .set({ playerId: body.playerId, updatedAt: new Date() })
        .where(eq(summoners.id, id))
        .returning()

    if (!updated) {
        return c.json({ error: 'Summoner not found' }, 404)
    }

    await Promise.all([invalidatePattern('cache:*leaderboard*'), invalidatePattern('cache:*players*'), invalidatePattern('live:*')])
    return c.json(updated)
})

adminRoute.delete('/summoners/:id', adminAuth, async (c) => {
    const id = c.req.param('id')!

    await db.delete(summoners).where(eq(summoners.id, id))

    await Promise.all([invalidatePattern('cache:*leaderboard*'), invalidatePattern('cache:*players*'), invalidatePattern('live:*')])
    return c.json({ success: true })
})

adminRoute.get('/players', adminAuth, async (c) => {
    const search = c.req.query('search')
    const limit = Math.min(200, safeParseInt(c.req.query('limit'), 50))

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
    const page = safeParseInt(c.req.query('page'), 1)
    const limit = Math.min(200, safeParseInt(c.req.query('limit'), 50))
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

adminRoute.get('/pentakill-videos', adminAuth, async (c) => {
    const page = safeParseInt(c.req.query('page'), 1)
    const limit = Math.min(200, safeParseInt(c.req.query('limit'), 50))
    const offset = (page - 1) * limit
    const search = c.req.query('search')

    const whereClause = search
        ? ilike(players.rosterName, `%${search}%`)
        : undefined

    try {
        const [rows, [{ total }]] = await Promise.all([
            db
                .select({
                    id: playerPentakillVideos.id,
                    url: playerPentakillVideos.url,
                    championId: playerPentakillVideos.championId,
                    createdAt: playerPentakillVideos.createdAt,
                    updatedAt: playerPentakillVideos.updatedAt,
                    playerId: players.id,
                    playerSlug: players.slug,
                    playerRosterName: players.rosterName,
                    playerPhoto: players.photo,
                })
                .from(playerPentakillVideos)
                .innerJoin(players, eq(playerPentakillVideos.playerId, players.id))
                .where(whereClause)
                .orderBy(desc(playerPentakillVideos.createdAt), desc(playerPentakillVideos.id))
                .limit(limit)
                .offset(offset),
            db
                .select({ total: sql<number>`count(*)` })
                .from(playerPentakillVideos)
                .innerJoin(players, eq(playerPentakillVideos.playerId, players.id))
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
        console.error('[Admin] Pentakill videos error:', error)
        return c.json({ error: 'Failed to fetch pentakill videos' }, 500)
    }
})

adminRoute.post('/pentakill-videos', adminAuth, async (c) => {
    const body = await parseJsonBody<{ playerId?: number; championId?: number; url?: string }>(c)
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

    if (!body.playerId || !body.championId || !body.url?.trim()) {
        return c.json({ error: 'playerId, championId and url are required' }, 400)
    }

    const [created] = await db.insert(playerPentakillVideos).values({
        playerId: body.playerId,
        championId: body.championId,
        url: body.url.trim(),
    }).returning()

    await invalidatePattern('cache:*players*')
    return c.json(created, 201)
})

adminRoute.patch('/pentakill-videos/:id', adminAuth, async (c) => {
    const id = safeNumber(c.req.param('id'), 0)
    const body = await parseJsonBody<{ playerId?: number; championId?: number; url?: string }>(c)
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

    if (!id) {
        return c.json({ error: 'Invalid id' }, 400)
    }

    if (!body.playerId || !body.championId || !body.url?.trim()) {
        return c.json({ error: 'playerId, championId and url are required' }, 400)
    }

    const [updated] = await db.update(playerPentakillVideos)
        .set({
            playerId: body.playerId,
            championId: body.championId,
            url: body.url.trim(),
            updatedAt: new Date(),
        })
        .where(eq(playerPentakillVideos.id, id))
        .returning()

    if (!updated) {
        return c.json({ error: 'Pentakill video not found' }, 404)
    }

    await invalidatePattern('cache:*players*')
    return c.json(updated)
})

adminRoute.delete('/pentakill-videos/:id', adminAuth, async (c) => {
    const id = safeNumber(c.req.param('id'), 0)

    if (!id) {
        return c.json({ error: 'Invalid id' }, 400)
    }

    await db.delete(playerPentakillVideos).where(eq(playerPentakillVideos.id, id))

    await invalidatePattern('cache:*players*')
    return c.json({ success: true })
})

adminRoute.get('/seasons', adminAuth, async (c) => {
    const seasonRows = await db.query.seasons.findMany({
        with: {
            splits: {
                with: {
                    regionWindows: true,
                },
                orderBy: [asc(splits.order)],
            },
        },
        orderBy: [asc(seasons.order)],
    })

    return c.json(seasonRows)
})

adminRoute.post('/seasons', adminAuth, async (c) => {
    const body = await parseJsonBody<{ name?: string; order?: number }>(c)
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

    if (!body.name?.trim() || !body.order) {
        return c.json({ error: 'name and order are required' }, 400)
    }

    const [created] = await db.insert(seasons).values({
        name: body.name.trim(),
        order: body.order,
    }).returning()

    return c.json(created, 201)
})

adminRoute.patch('/seasons/:id', adminAuth, async (c) => {
    const id = safeNumber(c.req.param('id'), 0)
    const body = await parseJsonBody<{ name?: string; order?: number }>(c)
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

    if (!id || !body.name?.trim() || !body.order) {
        return c.json({ error: 'id, name and order are required' }, 400)
    }

    const [updated] = await db.update(seasons)
        .set({
            name: body.name.trim(),
            order: body.order,
            updatedAt: new Date(),
        })
        .where(eq(seasons.id, id))
        .returning()

    if (!updated) return c.json({ error: 'Season not found' }, 404)

    return c.json(updated)
})

adminRoute.post('/splits', adminAuth, async (c) => {
    const body = await parseJsonBody<{ seasonId?: number; name?: string | null; order?: number }>(c)
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

    if (!body.seasonId || !body.order) {
        return c.json({ error: 'seasonId and order are required' }, 400)
    }

    const [created] = await db.insert(splits).values({
        seasonId: body.seasonId,
        name: body.name?.trim() || null,
        order: body.order,
    }).returning()

    return c.json(created, 201)
})

adminRoute.patch('/splits/:id', adminAuth, async (c) => {
    const id = safeNumber(c.req.param('id'), 0)
    const body = await parseJsonBody<{ name?: string | null; order?: number }>(c)
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

    if (!id || !body.order) {
        return c.json({ error: 'id and order are required' }, 400)
    }

    const [updated] = await db.update(splits)
        .set({
            name: body.name?.trim() || null,
            order: body.order,
            updatedAt: new Date(),
        })
        .where(eq(splits.id, id))
        .returning()

    if (!updated) return c.json({ error: 'Split not found' }, 404)

    return c.json(updated)
})

adminRoute.post('/splits/:id/current', adminAuth, async (c) => {
    const id = safeNumber(c.req.param('id'), 0)

    if (!id) {
        return c.json({ error: 'Invalid id' }, 400)
    }

    await db.update(splits).set({ isCurrent: false, updatedAt: new Date() }).where(ne(splits.id, id))
    const [updated] = await db.update(splits)
        .set({ isCurrent: true, updatedAt: new Date() })
        .where(eq(splits.id, id))
        .returning()

    if (!updated) return c.json({ error: 'Split not found' }, 404)

    return c.json(updated)
})

adminRoute.post('/split-region-windows', adminAuth, async (c) => {
    const body = await parseJsonBody<{ splitId?: number; regionCode?: string; endAt?: string | null }>(c)
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

    if (!body.splitId || !body.regionCode?.trim()) {
        return c.json({ error: 'splitId and regionCode are required' }, 400)
    }

    const regionCode = body.regionCode.trim().toUpperCase()
    const endAt = body.endAt ? new Date(body.endAt) : null

    const [created] = await db.insert(splitRegionWindows).values({
        splitId: body.splitId,
        regionCode,
        endAt,
    }).onConflictDoUpdate({
        target: [splitRegionWindows.splitId, splitRegionWindows.regionCode],
        set: {
            endAt,
            updatedAt: new Date(),
        },
    }).returning()

    return c.json(created, 201)
})

adminRoute.patch('/split-region-windows/:id', adminAuth, async (c) => {
    const id = safeNumber(c.req.param('id'), 0)
    const body = await parseJsonBody<{ endAt?: string | null; isArchived?: boolean }>(c)
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

    if (!id) {
        return c.json({ error: 'Invalid id' }, 400)
    }

    const [updated] = await db.update(splitRegionWindows)
        .set({
            endAt: body.endAt ? new Date(body.endAt) : null,
            isArchived: body.isArchived ?? false,
            archivedAt: body.isArchived ? new Date() : null,
            updatedAt: new Date(),
        })
        .where(eq(splitRegionWindows.id, id))
        .returning()

    if (!updated) return c.json({ error: 'Window not found' }, 404)

    return c.json(updated)
})
