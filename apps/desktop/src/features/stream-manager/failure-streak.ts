// Calls that repeat for a whole game or poll would flood the activity log if every failed
// attempt were logged, so a failure is reported when it starts or changes, and again only
// after a success has ended the streak.
import { errorMessage } from '../../tauri/commands.ts'

export function createFailureStreak(log: (message: string) => void, label: string) {
    let lastMessage: string | null = null

    return {
        succeeded: () => {
            lastMessage = null
        },
        failed: (err: unknown) => {
            const message = errorMessage(err)
            if (message !== lastMessage) log(`${label}: ${message}`)
            lastMessage = message
        },
    }
}
