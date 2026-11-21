import type { CommandError } from '../tauri/commands.ts'

// What a failed Tauri command rejects with: the Rust CommandError serialised to a plain object, or a
// bare string from a plugin. Never an Error, and the code under test must cope with exactly that.
export function rejectCommand(failure: CommandError | string): Promise<never> {
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- Tauri's invoke rejects with the serialised command error, never an Error
    return Promise.reject(failure)
}
