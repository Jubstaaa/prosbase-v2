import type { ObjectId } from 'mongodb'

export interface MatchTimelineDocument {
    _id?: ObjectId
    created_at: Date
    events: {
        item_purchases: {
            item_id: number
            timestamp: number
        }[]
        skill_level_ups: {
            skill_slot: number
            timestamp: number
        }[]
    }
    match_id: string
    match_info_id: number
    match_list_id: number
    patch: string
}
