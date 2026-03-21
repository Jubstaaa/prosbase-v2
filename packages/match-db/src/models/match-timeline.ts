import type { ObjectId } from 'mongodb'

export interface MatchTimelineDocument {
    _id?: ObjectId
    match_id: string
    match_list_id: number
    match_info_id: number
    patch: string
    events: {
        item_purchases: Array<{
            item_id: number
            timestamp: number
        }>
        skill_level_ups: Array<{
            skill_slot: number
            timestamp: number
        }>
    }
    created_at: Date
}
