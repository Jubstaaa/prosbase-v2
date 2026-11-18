import { Hono } from 'hono'
import { setCookie, deleteCookie, getCookie } from 'hono/cookie'
import type { Context } from 'hono'
import { extname } from 'node:path'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { createToken, getAdminPassword, verifyToken } from '../middleware/auth.ts'
import { adminAuth } from '../middleware/auth.ts'
import { invalidatePattern } from '../middleware/cache.ts'
import { db } from '@prosbase/db'
import { summoners, players, teams, matchInfo, playerPentakillVideos, playerNationalities, playerSocialLinks, seasons, splits, splitRegionWindows, profileRequests, PROFILE_REQUEST_STATUSES } from '@prosbase/db/schema'
import type { ProfileRequestStatus } from '@prosbase/db/schema'
import { eq, isNull, like, desc, sql, and, or, gte, asc, ne, inArray, exists, not } from 'drizzle-orm'
import { getAccountByRiotId, getActiveRegion, getSummonerByPuuid, getLeagueEntriesByPuuid } from '@prosbase/riot-api'
import { parseRiotId, playerMatches, playerRelevance } from '../services/search.service.ts'
import { getLatestPatch } from '../services/probuilds.service.ts'
import { findSummonerIds, playerFilter, summonerFilter } from '../lib/search-filters.ts'
import { xlsxResponse } from '../lib/xlsx.ts'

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

// The dashboard's player picker: the shared filter plus the global search's fuzzy match.
function playerSearchCondition(search: string) {
    return or(playerFilter(search), playerMatches(parseRiotId(search.trim()).name))
}

export const adminRoute = new Hono()

// Admin responses are per-user and auth-sensitive: never cache them (Cloudflare/proxies included).
adminRoute.use('*', async (c, next) => {
    await next()
    c.header('Cache-Control', 'no-store, no-cache, must-revalidate, private')
    c.header('Pragma', 'no-cache')
})

const spacesBucket = process.env.DO_SPACES_BUCKET
const spacesRegion = process.env.DO_SPACES_REGION
const spacesEndpoint = process.env.DO_SPACES_ENDPOINT
const spacesPublicUrl = process.env.DO_SPACES_PUBLIC_URL
const spacesKey = process.env.DO_SPACES_KEY
const spacesSecret = process.env.DO_SPACES_SECRET

const spacesClient = spacesBucket && spacesRegion && spacesEndpoint && spacesKey && spacesSecret
    ? new S3Client({
        region: spacesRegion,
        endpoint: spacesEndpoint,
        forcePathStyle: false,
        credentials: {
            accessKeyId: spacesKey,
            secretAccessKey: spacesSecret,
        },
    })
    : null

let sharpModulePromise: Promise<any> | null = null

async function getSharpModule() {
    if (!sharpModulePromise) {
        sharpModulePromise = import('sharp')
            .then((module) => module.default)
            .catch(() => null)
    }

    return sharpModulePromise
}

function slugify(value: string) {
    return value
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .replace(/-{2,}/g, '-')
}

async function buildUniquePlayerSlug(baseName: string, excludePlayerId?: number) {
    const baseSlug = slugify(baseName) || 'player'
    const existing = await db.query.players.findMany({
        where: like(players.slug, `${baseSlug}%`),
        columns: { id: true, slug: true },
    })

    const taken = new Set(
        existing
            .filter((row) => row.id !== excludePlayerId)
            .map((row) => row.slug),
    )

    if (!taken.has(baseSlug)) return baseSlug

    let suffix = 1
    while (taken.has(`${baseSlug}-${suffix}`)) {
        suffix++
    }

    return `${baseSlug}-${suffix}`
}

async function syncPlayerRelations(
    tx: any,
    playerId: number,
    data: { nationalities?: string[]; socialLinks?: Array<{ platform: string; link: string }> },
) {
    await tx.delete(playerNationalities).where(eq(playerNationalities.playerId, playerId))
    await tx.delete(playerSocialLinks).where(eq(playerSocialLinks.playerId, playerId))

    const nationalityValues = [...new Set((data.nationalities ?? [])
        .map((value) => value.trim().toUpperCase())
        .filter((value) => /^[A-Z]{2}$/.test(value)))]

    if (nationalityValues.length > 0) {
        await tx.insert(playerNationalities).values(
            nationalityValues.map((countryCode) => ({ playerId, countryCode })),
        )
    }

    const socialValues = (data.socialLinks ?? [])
        .map((entry) => ({
            playerId,
            platform: entry.platform.trim().toUpperCase(),
            link: entry.link.trim(),
        }))
        .filter((entry) => entry.platform && entry.link)

    if (socialValues.length > 0) {
        await tx.insert(playerSocialLinks).values(socialValues)
    }
}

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
    const isProduction = process.env.NODE_ENV === 'production'
    deleteCookie(c, 'admin_token', {
        path: '/',
        secure: isProduction,
        sameSite: isProduction ? 'None' : 'Lax',
    })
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

function findSummonerWithPlayer(puuid: string) {
    return db.query.summoners.findFirst({
        where: eq(summoners.id, puuid),
        with: { player: { columns: { rosterName: true, slug: true } } },
    })
}

function alreadyAddedMessage(summoner: { gameName: string, tagLine: string, region: string, player: { rosterName: string | null, slug: string } | null }) {
    const account = `${summoner.gameName}#${summoner.tagLine} (${summoner.region})`
    return summoner.player
        ? `${account} is already added and assigned to ${summoner.player.rosterName ?? summoner.player.slug} (/player/${summoner.player.slug})`
        : `${account} is already added but not assigned to a player; find it in the list below and assign it`
}

adminRoute.post('/summoners/fetch', adminAuth, async (c) => {
    const body = await parseJsonBody<{ gameName: string; tagLine: string; region: string }>(c)
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400)
    const { gameName, tagLine, region } = body

    if (!gameName || !tagLine || !region) {
        return c.json({ error: 'gameName, tagLine and region are required' }, 400)
    }

    try {
        const account = await getAccountByRiotId(gameName, tagLine, region)

        const existing = await findSummonerWithPlayer(account.puuid)
        if (existing) return c.json({ error: alreadyAddedMessage(existing) }, 409)

        // The region picked in the form may be stale after a transfer; Riot knows where
        // the account plays now, and summoner/league calls must go there.
        const activeRegion = await getActiveRegion(account.puuid, region) ?? region.toUpperCase()
        const [summoner, leagueEntries] = await Promise.all([
            getSummonerByPuuid(account.puuid, activeRegion),
            getLeagueEntriesByPuuid(account.puuid, activeRegion),
        ])

        const soloQueue = leagueEntries.find(e => e.queueType === 'RANKED_SOLO_5x5')

        return c.json({
            puuid: account.puuid,
            gameName: account.gameName,
            tagLine: account.tagLine,
            profileIcon: summoner.profileIconId,
            summonerLevel: summoner.summonerLevel,
            region: activeRegion,
            rank: soloQueue ? `${soloQueue.tier} ${soloQueue.rank}` : null,
            leaguePoints: soloQueue?.leaguePoints ?? 0,
            wins: soloQueue?.wins ?? 0,
            losses: soloQueue?.losses ?? 0,
        })
    } catch (error) {
        console.error('[Admin] Fetch summoner error:', error)
        const notFound = error instanceof Error && error.message.includes('404')
        return c.json({ error: notFound ? `No Riot account named ${gameName}#${tagLine}` : 'Riot API error, try again' }, notFound ? 404 : 502)
    }
})

adminRoute.post('/summoners', adminAuth, async (c) => {
    const body = await parseJsonBody<any>(c)
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400)

    const existing = await findSummonerWithPlayer(body.puuid)

    if (existing) {
        return c.json({ error: alreadyAddedMessage(existing), summoner: existing }, 409)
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

function summonerListQuery(query: { search?: string, unassigned?: string, region?: string }) {
    const conditions = []
    const search = query.search && query.search !== 'undefined' && query.search !== 'null' ? query.search : undefined

    if (query.unassigned === 'true') conditions.push(isNull(summoners.playerId))
    if (query.region) conditions.push(eq(summoners.region, query.region.toUpperCase()))

    if (search) {
        const byPlayer = inArray(
            summoners.playerId,
            db.select({ id: players.id }).from(players).where(playerFilter(search)),
        )
        conditions.push(or(summonerFilter(search), byPlayer)!)
    }

    // A short name matches thousands of accounts; exact and prefix hits must come
    // before LP or they land on page 5.
    const name = search ? parseRiotId(search.trim()).name : null
    const orderBy = name
        ? [
            sql`(lower(${summoners.gameName}) = lower(${name})) desc`,
            sql`(${summoners.gameName} ILIKE ${`${name}%`}) desc`,
            desc(summoners.leaguePoints),
        ]
        : [desc(summoners.leaguePoints)]

    return { where: conditions.length > 0 ? and(...conditions) : undefined, orderBy }
}

adminRoute.get('/summoners', adminAuth, async (c) => {
    const page = safeParseInt(c.req.query('page'), 1)
    const limit = Math.min(200, safeParseInt(c.req.query('limit'), 50))
    const offset = (page - 1) * limit
    const { where, orderBy } = summonerListQuery(c.req.query())

    const [data, countResult] = await Promise.all([
        db.query.summoners.findMany({
            where,
            with: { player: true },
            limit,
            offset,
            orderBy,
        }),
        db.select({ count: sql<number>`count(*)` }).from(summoners).where(where),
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
    const source = c.req.query('source')

    const conditions = []

    if (search) {
        const cond = playerSearchCondition(search)
        if (cond) conditions.push(cond)
    }

    if (source === 'manual' || source === 'fandom') {
        conditions.push(eq(players.source, source))
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    const data = await db.query.players.findMany({
        where: whereClause,
        orderBy: search ? playerRelevance(parseRiotId(search.trim()).name) : undefined,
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

adminRoute.post('/player-images', adminAuth, async (c) => {
    if (!spacesClient || !spacesBucket || !spacesPublicUrl) {
        return c.json({ error: 'Object storage is not configured' }, 500)
    }

    const body = await c.req.parseBody()
    const file = body.file

    if (!(file instanceof File)) {
        return c.json({ error: 'file is required' }, 400)
    }

    const extensionFromName = extname(file.name || '').toLowerCase()
    const fileNameBase = extensionFromName
        ? file.name.slice(0, -extensionFromName.length)
        : file.name || 'player'
    const sanitizedBaseName = slugify(fileNameBase) || 'player'
    const sourceBuffer = Buffer.from(await file.arrayBuffer())
    const sharp = await getSharpModule()

    const bodyBuffer = sharp
        ? await sharp(sourceBuffer)
            .rotate()
            .resize({
                width: 1200,
                height: 1200,
                fit: 'inside',
                withoutEnlargement: true,
            })
            .webp({
                quality: 82,
                effort: 5,
            })
            .toBuffer()
        : sourceBuffer
    const outputExtension = sharp ? 'webp' : (extensionFromName.replace(/^\./, '') || 'bin')
    const contentType = sharp ? 'image/webp' : (file.type || 'application/octet-stream')
    const fileName = `players/${Date.now()}-${sanitizedBaseName}.${outputExtension}`

    await spacesClient.send(new PutObjectCommand({
        Bucket: spacesBucket,
        Key: fileName,
        Body: bodyBuffer,
        ACL: 'public-read',
        ContentType: contentType,
        CacheControl: 'public, max-age=31536000, immutable',
    }))

    const url = `${spacesPublicUrl.replace(/\/$/, '')}/${fileName}`
    return c.json({ url }, 201)
})

function playerListWhere(query: { search?: string, source?: string, accounts?: string }) {
    const conditions = []
    const source = query.source ?? 'manual'
    const hasAccounts = exists(db.select({ id: summoners.id }).from(summoners).where(eq(summoners.playerId, players.id)))

    if (source === 'manual' || source === 'fandom') conditions.push(eq(players.source, source))
    if (query.accounts === 'with') conditions.push(hasAccounts)
    if (query.accounts === 'without') conditions.push(not(hasAccounts))
    if (query.search) conditions.push(playerFilter(query.search))

    return conditions.length > 0 ? and(...conditions) : undefined
}

adminRoute.get('/export/summoners', adminAuth, async (c) => {
    const { where, orderBy } = summonerListQuery(c.req.query())
    const rows = await db
        .select({
            gameName: summoners.gameName,
            tagLine: summoners.tagLine,
            region: summoners.region,
            rank: summoners.rank,
            leaguePoints: summoners.leaguePoints,
            wins: summoners.wins,
            losses: summoners.losses,
            peakedRank: summoners.peakedRank,
            peakedLp: summoners.peakedLp,
            player: players.rosterName,
            playerSlug: players.slug,
            updatedAt: summoners.updatedAt,
        })
        .from(summoners)
        .leftJoin(players, eq(summoners.playerId, players.id))
        .where(where)
        .orderBy(...orderBy)

    return xlsxResponse(c, `prosbase-summoners-${new Date().toISOString().slice(0, 10)}.xlsx`, [
        { header: 'Game name', key: 'gameName', width: 24 },
        { header: 'Tag', key: 'tagLine', width: 10 },
        { header: 'Region', key: 'region', width: 8 },
        { header: 'Rank', key: 'rank', width: 16 },
        { header: 'LP', key: 'leaguePoints', width: 8 },
        { header: 'Wins', key: 'wins', width: 8 },
        { header: 'Losses', key: 'losses', width: 8 },
        { header: 'Peak rank', key: 'peakedRank', width: 16 },
        { header: 'Peak LP', key: 'peakedLp', width: 8 },
        { header: 'Player', key: 'player', width: 20 },
        { header: 'Player slug', key: 'playerSlug', width: 20 },
        { header: 'Updated', key: 'updatedAt', width: 20 },
    ], rows)
})

adminRoute.get('/export/players', adminAuth, async (c) => {
    const rows = await db
        .select({
            rosterName: players.rosterName,
            realName: players.realName,
            slug: players.slug,
            source: players.source,
            role: players.role,
            team: teams.name,
            countries: sql<string>`(select string_agg(${playerNationalities.countryCode}, ', ') from ${playerNationalities} where ${playerNationalities.playerId} = ${players.id})`,
            accounts: sql<number>`(select count(*)::int from ${summoners} where ${summoners.playerId} = ${players.id})`,
            peakRank: players.peakRank,
            peakLeaguePoints: players.peakLeaguePoints,
            peakRegion: players.peakRegion,
        })
        .from(players)
        .leftJoin(teams, eq(players.teamId, teams.id))
        .where(playerListWhere(c.req.query()))
        .orderBy(desc(players.peakLp), asc(players.slug))

    return xlsxResponse(c, `prosbase-players-${new Date().toISOString().slice(0, 10)}.xlsx`, [
        { header: 'Roster name', key: 'rosterName', width: 20 },
        { header: 'Real name', key: 'realName', width: 24 },
        { header: 'Slug', key: 'slug', width: 20 },
        { header: 'Source', key: 'source', width: 10 },
        { header: 'Role', key: 'role', width: 10 },
        { header: 'Team', key: 'team', width: 24 },
        { header: 'Countries', key: 'countries', width: 12 },
        { header: 'Accounts', key: 'accounts', width: 10 },
        { header: 'Peak rank', key: 'peakRank', width: 16 },
        { header: 'Peak LP', key: 'peakLeaguePoints', width: 10 },
        { header: 'Peak region', key: 'peakRegion', width: 10 },
    ], rows)
})

adminRoute.get('/manual-players', adminAuth, async (c) => {
    const page = parseInt(c.req.query('page') ?? '1')
    const limit = parseInt(c.req.query('limit') ?? '20')
    const offset = (page - 1) * limit
    const whereClause = playerListWhere(c.req.query())

    const [data, countResult] = await Promise.all([
        db.query.players.findMany({
            where: whereClause,
            with: {
                team: {
                    columns: { id: true, name: true, logo: true },
                },
                nationalities: true,
                socialLinks: true,
            },
            limit,
            offset,
            orderBy: [desc(players.createdAt)],
        }),
        db.select({ count: sql<number>`count(*)` }).from(players).where(whereClause),
    ])

    const playerIds = data.map((player) => player.id)
    const linkedSummoners = playerIds.length > 0
        ? await db.query.summoners.findMany({
            where: inArray(summoners.playerId, playerIds),
            columns: {
                id: true,
                gameName: true,
                tagLine: true,
                region: true,
                playerId: true,
            },
            orderBy: [asc(summoners.gameName), asc(summoners.tagLine)],
        })
        : []

    return c.json({
        data: data.map((player) => ({
            ...player,
            summoners: linkedSummoners.filter((summoner) => summoner.playerId === player.id),
        })),
        pagination: {
            page,
            limit,
            total: Number(countResult[0]?.count ?? 0),
            totalPages: Math.ceil(Number(countResult[0]?.count ?? 0) / limit),
        },
    })
})

adminRoute.post('/manual-players', adminAuth, async (c) => {
    const body = await c.req.json<{
        rosterName?: string
        realName?: string | null
        role?: string | null
        teamId?: number | null
        birthdate?: string | null
        photo?: string | null
        nationalities?: string[]
        socialLinks?: Array<{ platform: string; link: string }>
        summonerIds?: string[]
    }>()

    if (!body.rosterName?.trim()) {
        return c.json({ error: 'rosterName is required' }, 400)
    }

    const created = await db.transaction(async (tx) => {
        const nextManualId = await tx
            .select({ nextId: sql<number>`coalesce(min(${players.id}), 0) - 1` })
            .from(players)
            .where(sql`${players.id} < 0`)
        const id = Number(nextManualId[0]?.nextId ?? -1)
        const slug = await buildUniquePlayerSlug(body.rosterName.trim())

        const [player] = await tx.insert(players).values({
            id,
            source: 'manual',
            rosterName: body.rosterName.trim(),
            realName: body.realName?.trim() || null,
            slug,
            role: body.role?.trim().toUpperCase() || null,
            teamId: body.teamId ?? null,
            birthdate: body.birthdate || null,
            photo: body.photo?.trim() || null,
            updatedAt: new Date(),
        }).returning()

        await syncPlayerRelations(tx, player.id, body)

        const summonerIds = [...new Set((body.summonerIds ?? []).filter(Boolean))]
        if (summonerIds.length > 0) {
            await tx.update(summoners)
                .set({ playerId: player.id, updatedAt: new Date() })
                .where(inArray(summoners.id, summonerIds))
        }

        return player
    })

    return c.json(created, 201)
})

adminRoute.patch('/manual-players/:id', adminAuth, async (c) => {
    const id = Number(c.req.param('id'))
    const body = await c.req.json<{
        rosterName?: string
        realName?: string | null
        role?: string | null
        teamId?: number | null
        birthdate?: string | null
        photo?: string | null
        nationalities?: string[]
        socialLinks?: Array<{ platform: string; link: string }>
        summonerIds?: string[]
    }>()

    if (!id) {
        return c.json({ error: 'Invalid id' }, 400)
    }

    const existing = await db.query.players.findFirst({
        where: and(eq(players.id, id), eq(players.source, 'manual')),
        columns: { id: true },
    })

    if (!existing) {
        return c.json({ error: 'Manual player not found' }, 404)
    }

    if (!body.rosterName?.trim()) {
        return c.json({ error: 'rosterName is required' }, 400)
    }

    const updated = await db.transaction(async (tx) => {
        const slug = await buildUniquePlayerSlug(body.rosterName!.trim(), id)

        const [player] = await tx.update(players)
            .set({
                rosterName: body.rosterName!.trim(),
                realName: body.realName?.trim() || null,
                slug,
                role: body.role?.trim().toUpperCase() || null,
                teamId: body.teamId ?? null,
                birthdate: body.birthdate || null,
                photo: body.photo?.trim() || null,
                updatedAt: new Date(),
            })
            .where(and(eq(players.id, id), eq(players.source, 'manual')))
            .returning()

        const currentlyAssigned = await tx.query.summoners.findMany({
            where: eq(summoners.playerId, id),
            columns: { id: true },
        })

        const nextSummonerIds = [...new Set((body.summonerIds ?? []).filter(Boolean))]
        const currentSummonerIds = currentlyAssigned.map((summoner) => summoner.id)

        if (currentSummonerIds.length > 0) {
            await tx.update(summoners)
                .set({ playerId: null, updatedAt: new Date() })
                .where(inArray(summoners.id, currentSummonerIds))
        }

        if (nextSummonerIds.length > 0) {
            await tx.update(summoners)
                .set({ playerId: id, updatedAt: new Date() })
                .where(inArray(summoners.id, nextSummonerIds))
        }

        await syncPlayerRelations(tx, id, body)

        return player
    })

    return c.json(updated)
})

adminRoute.delete('/manual-players/:id', adminAuth, async (c) => {
    const id = Number(c.req.param('id'))

    if (!id) {
        return c.json({ error: 'Invalid id' }, 400)
    }

    const existing = await db.query.players.findFirst({
        where: and(eq(players.id, id), eq(players.source, 'manual')),
        columns: { id: true },
    })

    if (!existing) {
        return c.json({ error: 'Manual player not found' }, 404)
    }

    await db.transaction(async (tx) => {
        await tx.update(summoners)
            .set({ playerId: null, updatedAt: new Date() })
            .where(eq(summoners.playerId, id))
        await tx.delete(players).where(and(eq(players.id, id), eq(players.source, 'manual')))
    })

    return c.json({ success: true })
})

adminRoute.patch('/players/:id/women-league', adminAuth, async (c) => {
    const id = Number(c.req.param('id'))
    const { womenLeague } = await c.req.json<{ womenLeague?: boolean }>()
    if (!id || typeof womenLeague !== 'boolean') return c.json({ error: 'womenLeague must be a boolean' }, 400)

    const [player] = await db.update(players)
        .set({ womenLeague, updatedAt: new Date() })
        .where(eq(players.id, id))
        .returning({ id: players.id, womenLeague: players.womenLeague })
    if (!player) return c.json({ error: 'Player not found' }, 404)
    return c.json(player)
})

adminRoute.post('/manual-players/:id/merge', adminAuth, async (c) => {
    const manualPlayerId = Number(c.req.param('id'))
    const body = await c.req.json<{ targetPlayerId?: number }>()
    const targetPlayerId = body.targetPlayerId

    if (!manualPlayerId || !targetPlayerId) {
        return c.json({ error: 'manual player id and targetPlayerId are required' }, 400)
    }

    const manualPlayer = await db.query.players.findFirst({
        where: and(eq(players.id, manualPlayerId), eq(players.source, 'manual')),
        columns: { id: true, slug: true, rosterName: true },
    })

    const targetPlayer = await db.query.players.findFirst({
        where: and(eq(players.id, targetPlayerId), eq(players.source, 'fandom')),
        columns: { id: true, slug: true, rosterName: true },
    })

    if (!manualPlayer) {
        return c.json({ error: 'Manual player not found' }, 404)
    }

    if (!targetPlayer) {
        return c.json({ error: 'Target fandom player not found' }, 404)
    }

    await db.transaction(async (tx) => {
        await tx.update(summoners)
            .set({ playerId: targetPlayer.id, updatedAt: new Date() })
            .where(eq(summoners.playerId, manualPlayer.id))

        await tx.update(playerPentakillVideos)
            .set({ playerId: targetPlayer.id, updatedAt: new Date() })
            .where(eq(playerPentakillVideos.playerId, manualPlayer.id))

        // Leaguepedia keeps its own values: only platforms and countries it lacks are carried over.
        await tx.execute(sql`
            INSERT INTO ${playerSocialLinks} (player_id, platform, link)
            SELECT ${targetPlayer.id}, platform, link FROM ${playerSocialLinks} WHERE player_id = ${manualPlayer.id}
            ON CONFLICT (player_id, platform) DO NOTHING
        `)
        await tx.execute(sql`
            INSERT INTO ${playerNationalities} (player_id, country_code)
            SELECT ${targetPlayer.id}, country_code FROM ${playerNationalities} WHERE player_id = ${manualPlayer.id}
            ON CONFLICT (player_id, country_code) DO NOTHING
        `)
        await tx.update(players)
            .set({ womenLeague: sql`coalesce(${players.womenLeague}, (select women_league from ${players} where id = ${manualPlayer.id}))` })
            .where(eq(players.id, targetPlayer.id))

        await tx.delete(players).where(eq(players.id, manualPlayer.id))
    })

    return c.json({ success: true })
})

adminRoute.get('/pentakills', adminAuth, async (c) => {
    const page = safeParseInt(c.req.query('page'), 1)
    const limit = Math.min(200, safeParseInt(c.req.query('limit'), 50))
    const offset = (page - 1) * limit
    const search = c.req.query('search')

    try {
        // Only the current patch is reviewed; older pentakills are never shown here.
        const patch = await getLatestPatch()
        const conditions = [gte(matchInfo.pentaKills, 1)]
        if (patch) conditions.push(eq(matchInfo.patch, patch))
        if (search) {
            conditions.push(inArray(matchInfo.summonerId, await findSummonerIds(search)))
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
            patch,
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
        ? playerFilter(search)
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

function isProfileRequestStatus(value: unknown): value is ProfileRequestStatus {
    return PROFILE_REQUEST_STATUSES.includes(value as ProfileRequestStatus)
}

adminRoute.get('/profile-requests', adminAuth, async (c) => {
    const page = safeParseInt(c.req.query('page'), 1)
    const limit = Math.min(200, safeParseInt(c.req.query('limit'), 50))
    const offset = (page - 1) * limit
    const status = c.req.query('status')
    const whereClause = isProfileRequestStatus(status) ? eq(profileRequests.status, status) : undefined

    const [rows, [countRow]] = await Promise.all([
        db
            .select()
            .from(profileRequests)
            .where(whereClause)
            .orderBy(desc(profileRequests.createdAt))
            .limit(limit)
            .offset(offset),
        db
            .select({ total: sql<number>`count(*)` })
            .from(profileRequests)
            .where(whereClause),
    ])

    const total = Number(countRow?.total ?? 0)

    return c.json({
        data: rows,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    })
})

adminRoute.patch('/profile-requests/:id', adminAuth, async (c) => {
    const id = safeParseInt(c.req.param('id'), 0)
    const body = await parseJsonBody<{ status?: unknown }>(c)
    if (!isProfileRequestStatus(body?.status)) return c.json({ error: 'Invalid status' }, 400)

    const [updated] = await db
        .update(profileRequests)
        .set({ status: body.status })
        .where(eq(profileRequests.id, id))
        .returning()

    if (!updated) return c.json({ error: 'Profile request not found' }, 404)

    return c.json(updated)
})
