import { MongoClient } from 'mongodb'
import type { MatchTimelineDocument } from './models/match-timeline.ts'

const mongoUrl = process.env.MONGODB_URL!

const client = new MongoClient(mongoUrl)

export const mongo = client

export function getMatchDb() {
    return client.db('prosbase')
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
