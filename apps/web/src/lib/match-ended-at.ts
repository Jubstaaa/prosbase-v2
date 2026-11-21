// Matches are timestamped by kickoff, but a game runs 15-35 minutes, so measuring age
// from the start makes freshly collected builds read as half an hour old. Measured
// pipeline lag from final whistle to stored row is ~4 minutes.
export function matchEndedAt(gameStartTime: string | Date | null, durationMinutes?: number | null, durationSeconds?: number | null): Date {
    const started = new Date(gameStartTime ?? 0).getTime()
    return new Date(started + ((durationMinutes ?? 0) * 60 + (durationSeconds ?? 0)) * 1000)
}
