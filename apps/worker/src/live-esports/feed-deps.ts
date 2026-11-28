import { fetchLatestWindow, fetchWindow } from '@prosbase/lolesports'

export interface FeedDeps {
    fetchLatestWindow: (gameId: string) => ReturnType<typeof fetchLatestWindow>
    fetchWindow: (gameId: string) => ReturnType<typeof fetchWindow>
    now: () => number
}

export const defaultFeedDeps: FeedDeps = {
    fetchLatestWindow: gameId => fetchLatestWindow(gameId),
    fetchWindow: gameId => fetchWindow(gameId),
    now: () => Date.now(),
}
