import { describe, expect, mock, test } from 'bun:test'

import { AutoUpdater } from './updater.ts'

import type { PendingUpdate } from './updater.ts'

function fakeUpdate(overrides: Partial<PendingUpdate> = {}) {
    return {
        version: '0.1.17',
        download: mock(async () => {}),
        install: mock(async () => {}),
        ...overrides,
    }
}

function setup(update: PendingUpdate | null, streaming = false) {
    const logs: string[] = []
    const relaunch = mock(async () => {})
    const check = mock(() => Promise.resolve(update))
    const updater = new AutoUpdater({ check, relaunch, log: (message) => logs.push(message) })
    if (streaming) updater.streamStarted()
    return { updater, logs, relaunch, check }
}

describe('AutoUpdater', () => {
    test('installs and relaunches right away when no stream is running', async () => {
        const update = fakeUpdate()
        const { updater, relaunch } = setup(update)

        await updater.checkForUpdate()

        expect(update.download).toHaveBeenCalledTimes(1)
        expect(update.install).toHaveBeenCalledTimes(1)
        expect(relaunch).toHaveBeenCalledTimes(1)
    })

    test('downloads during a stream but installs only after the operator presses Stop', async () => {
        const update = fakeUpdate()
        const { updater, logs, relaunch } = setup(update, true)

        await updater.checkForUpdate()

        expect(update.download).toHaveBeenCalledTimes(1)
        expect(update.install).not.toHaveBeenCalled()
        expect(logs.filter((l) => l.includes('after you press Stop'))).toHaveLength(1)

        await updater.runEnded('stopped')

        expect(update.install).toHaveBeenCalledTimes(1)
        expect(relaunch).toHaveBeenCalledTimes(1)
    })

    test.each(['auth-expired', 'connect-failed'] as const)('keeps waiting when the run ends by %s', async (reason) => {
        const update = fakeUpdate()
        const { updater, relaunch } = setup(update, true)

        await updater.checkForUpdate()
        await updater.runEnded(reason)
        await updater.checkForUpdate()

        expect(update.install).not.toHaveBeenCalled()
        expect(relaunch).not.toHaveBeenCalled()
    })

    test('an update found after Stop installs at once', async () => {
        const update = fakeUpdate()
        const { updater, check } = setup(null, true)
        await updater.runEnded('stopped')

        check.mockImplementation(() => Promise.resolve(update))
        await updater.checkForUpdate()

        expect(update.install).toHaveBeenCalledTimes(1)
    })

    test('does not check again while a downloaded update waits', async () => {
        const { updater, check } = setup(fakeUpdate(), true)

        await updater.checkForUpdate()
        await updater.checkForUpdate()

        expect(check).toHaveBeenCalledTimes(1)
    })

    test('does nothing when there is no update', async () => {
        const { updater, logs, relaunch } = setup(null)

        await updater.checkForUpdate()

        expect(logs).toEqual([])
        expect(relaunch).not.toHaveBeenCalled()
    })

    test('logs a failed download and tries again on the next check', async () => {
        const update = fakeUpdate({ download: mock(async () => Promise.reject(new Error('offline'))) })
        const { updater, logs, check } = setup(update)

        await updater.checkForUpdate()
        await updater.checkForUpdate()

        expect(logs).toContain('Update check failed: Error: offline')
        expect(update.install).not.toHaveBeenCalled()
        expect(check).toHaveBeenCalledTimes(2)
    })

    test('logs a failed install and downloads again on the next check', async () => {
        const update = fakeUpdate({ install: mock(async () => Promise.reject(new Error('locked'))) })
        const { updater, logs, relaunch } = setup(update)

        await updater.checkForUpdate()
        await updater.checkForUpdate()

        expect(logs).toContain('Update install failed: Error: locked')
        expect(relaunch).not.toHaveBeenCalled()
        expect(update.download).toHaveBeenCalledTimes(2)
    })
})
