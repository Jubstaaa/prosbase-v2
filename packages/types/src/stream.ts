export interface StreamQuery {
    page?: number
    limit?: number
    search?: string
}

export interface StreamFilters {
    search?: string
    limit: number
    offset: number
}

export interface LiveStreamPlayer {
    rosterName: string | null
    slug: string
    photo: string | null
    role: string | null
    nationalities: { code: string }[]
}

export interface LiveStream {
    username: string
    viewerCount: number
    player: LiveStreamPlayer
}
