import { sharedLogger } from '@prosbase/shared/logger'
import { type Collection, MongoClient } from 'mongodb'

import type { MatchTimelineDocument } from './models/match-timeline.ts'

const MONGO_TIMEOUTS = {
    connectTimeoutMS: 5000,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 30_000,
}

let client: MongoClient | null = null

function getClient(): MongoClient {
    if (!client) {
        const mongoUrl = process.env.MONGODB_URL
        if (!mongoUrl) throw new Error('MONGODB_URL is not set')
        client = new MongoClient(mongoUrl, MONGO_TIMEOUTS)
    }
    return client
}

export const mongo = {
    get client(): MongoClient {
        return getClient()
    },
}

export async function ensureIndexes(): Promise<void> {
    const collection = getTimelineCollection()

    await collection.createIndex({ match_id: 1 })
    await collection
        .createIndex({ match_info_id: 1 }, { unique: true }, undefined)
        .catch((error: unknown) => {
            sharedLogger('match-db').error(
                { err: error },
                'match_info_id index is not unique yet; dedupe the collection, drop match_info_id_1 and restart'
            )
        })
    await collection.createIndex({ patch: 1 })
    await collection.createIndex(
        { created_at: 1 },
        { expireAfterSeconds: 90 * 24 * 60 * 60 },
        undefined
    )
}

export function getTimelineCollection(): Collection<MatchTimelineDocument> {
    return getMatchDb().collection<MatchTimelineDocument>(
        'match_timeline_events'
    )
}

function getMatchDb() {
    return getClient().db('prosbase')
}
