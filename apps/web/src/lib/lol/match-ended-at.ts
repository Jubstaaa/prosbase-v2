interface EndedBuild {
    gameDurationMinutes: null | number | undefined
    gameDurationSeconds: null | number | undefined
    gameStartTime: Date | null | string
}

export function matchEndedAt(
    gameStartTime: Date | null | string,
    durationMinutes?: null | number,
    durationSeconds?: null | number
): Date {
    const started = new Date(gameStartTime ?? 0).getTime()
    return new Date(
        started + ((durationMinutes ?? 0) * 60 + (durationSeconds ?? 0)) * 1000
    )
}

export function sortByMostRecentlyEnded<T extends EndedBuild>(builds: T[]) {
    const endedAt = (build: T) =>
        matchEndedAt(
            build.gameStartTime,
            build.gameDurationMinutes,
            build.gameDurationSeconds
        ).getTime()
    return builds.slice().sort((a, b) => endedAt(b) - endedAt(a))
}
