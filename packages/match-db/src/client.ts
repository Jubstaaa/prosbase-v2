import { MongoClient } from 'mongodb'
import type { MatchTimelineDocument } from './models/match-timeline.ts'

let client: MongoClient | null = null

function getClient() {
    if (!client) {
        const mongoUrl = process.env.MONGODB_URL
        if (!mongoUrl) throw new Error('MONGODB_URL is not set')
        client = new MongoClient(mongoUrl)
    }
    return client
}

export const mongo = { get client() { return getClient() } }

export function getMatchDb() {
    return getClient().db('prosbase')
}

export function getTimelineCollection() {
    return getMatchDb().collection<MatchTimelineDocument>('match_timeline_events')
}

export async function ensureIndexes() {
    const collection = getTimelineCollection()

    await collection.createIndex({ match_id: 1 })
    await collection.createIndex({ match_info_id: 1 })
    await collection.createIndex({ patch: 1 })
    await collection.createIndex(
        { created_at: 1 },
        { expireAfterSeconds: 90 * 24 * 60 * 60 },
    )
}
