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
