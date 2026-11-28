import { errorMessage } from '../../tauri/commands.ts'

export function createFailureStreak(
    log: (message: string) => void,
    label: string
) {
    let lastMessage: null | string = null

    return {
        failed: (err: unknown) => {
            const message = errorMessage(err)
            if (message !== lastMessage) log(`${label}: ${message}`)
            lastMessage = message
        },
        succeeded: () => {
            lastMessage = null
        },
    }
}
