import { fetchLatestWindow, fetchWindow } from '@prosbase/lolesports'

// The game-window calls and clock both the schedule and the live-games polls inject.
export interface FeedDeps {
    fetchLatestWindow: (gameId: string) => ReturnType<typeof fetchLatestWindow>
    fetchWindow: (gameId: string) => ReturnType<typeof fetchWindow>
    now: () => number
}

// Wrapped so the optional time and page arguments are never passed by accident.
export const defaultFeedDeps: FeedDeps = {
    fetchLatestWindow: (gameId) => fetchLatestWindow(gameId),
    fetchWindow: (gameId) => fetchWindow(gameId),
    now: () => Date.now(),
}
