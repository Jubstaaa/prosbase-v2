import type { CommandError } from '../tauri/commands.ts'

export function rejectCommand(failure: CommandError | string): Promise<never> {
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- Tauri's invoke rejects with the serialised command error, never an Error
    return Promise.reject(failure)
}
