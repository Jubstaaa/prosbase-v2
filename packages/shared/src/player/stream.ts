export interface LiveStream {
    player: LiveStreamPlayer
    username: string
    viewerCount: number
}

export interface LiveStreamPlayer {
    nationalities: { code: string }[]
    photo: null | string
    role: null | string
    rosterName: null | string
    slug: string
}

export interface StreamQuery {
    limit?: number
    page?: number
    search?: string
}
