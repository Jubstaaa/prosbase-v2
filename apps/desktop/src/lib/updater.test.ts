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
    const state = { streaming }
    const logs: string[] = []
    const relaunch = mock(async () => {})
    const check = mock(async () => update)
    const updater = new AutoUpdater({
        check,
        relaunch,
        isStreaming: () => state.streaming,
        log: (message) => logs.push(message),
    })
    return { updater, state, logs, relaunch, check }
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

    test('downloads during a stream but waits for it to stop before installing', async () => {
        const update = fakeUpdate()
        const { updater, state, logs, relaunch } = setup(update, true)

        await updater.checkForUpdate()
        await updater.installWhenIdle()

        expect(update.download).toHaveBeenCalledTimes(1)
        expect(update.install).not.toHaveBeenCalled()
        expect(logs.filter((l) => l.includes('after the stream manager stops'))).toHaveLength(1)

        state.streaming = false
        await updater.installWhenIdle()

        expect(update.install).toHaveBeenCalledTimes(1)
        expect(relaunch).toHaveBeenCalledTimes(1)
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
