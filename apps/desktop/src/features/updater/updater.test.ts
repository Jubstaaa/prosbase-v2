import { describe, expect, test, vi } from 'vitest'

import type { PendingUpdate } from './updater.ts'

import { AutoUpdater } from './updater.ts'

function fakeUpdate(overrides: Partial<PendingUpdate> = {}) {
    return {
        download: vi.fn(async () => {}),
        install: vi.fn(async () => {}),
        version: '0.1.17',
        ...overrides,
    }
}

function setup(update: null | PendingUpdate, streaming = false) {
    const logs: string[] = []
    const relaunch = vi.fn(async () => {})
    const check = vi.fn(() => Promise.resolve(update))
    const updater = new AutoUpdater({
        check,
        log: message => logs.push(message),
        relaunch,
    })
    if (streaming) updater.streamStarted()
    return { check, logs, relaunch, updater }
}

describe('AutoUpdater', () => {
    test('installs and relaunches right away when no stream is running', async () => {
        const update = fakeUpdate()
        const { relaunch, updater } = setup(update)

        await updater.checkForUpdate()

        expect(update.download).toHaveBeenCalledTimes(1)
        expect(update.install).toHaveBeenCalledTimes(1)
        expect(relaunch).toHaveBeenCalledTimes(1)
    })

    test('downloads during a stream but installs only after the operator presses Stop', async () => {
        const update = fakeUpdate()
        const { logs, relaunch, updater } = setup(update, true)

        await updater.checkForUpdate()

        expect(update.download).toHaveBeenCalledTimes(1)
        expect(update.install).not.toHaveBeenCalled()
        expect(
            logs.filter(l => l.includes('after you press Stop'))
        ).toHaveLength(1)

        await updater.runEnded('stopped')

        expect(update.install).toHaveBeenCalledTimes(1)
        expect(relaunch).toHaveBeenCalledTimes(1)
    })

    test.each(['auth-expired', 'connect-failed'] as const)(
        'keeps waiting when the run ends by %s',
        async reason => {
            const update = fakeUpdate()
            const { relaunch, updater } = setup(update, true)

            await updater.checkForUpdate()
            await updater.runEnded(reason)
            await updater.checkForUpdate()

            expect(update.install).not.toHaveBeenCalled()
            expect(relaunch).not.toHaveBeenCalled()
        }
    )

    test('an update found after Stop installs at once', async () => {
        const update = fakeUpdate()
        const { check, updater } = setup(null, true)
        await updater.runEnded('stopped')

        check.mockImplementation(() => Promise.resolve(update))
        await updater.checkForUpdate()

        expect(update.install).toHaveBeenCalledTimes(1)
    })

    test('does not check again while a downloaded update waits', async () => {
        const { check, updater } = setup(fakeUpdate(), true)

        await updater.checkForUpdate()
        await updater.checkForUpdate()

        expect(check).toHaveBeenCalledTimes(1)
    })

    test('does nothing when there is no update', async () => {
        const { logs, relaunch, updater } = setup(null)

        await updater.checkForUpdate()

        expect(logs).toEqual([])
        expect(relaunch).not.toHaveBeenCalled()
    })

    test('logs a failed download and tries again on the next check', async () => {
        const update = fakeUpdate({
            download: vi.fn(async () => {
                throw new Error('offline')
            }),
        })
        const { check, logs, updater } = setup(update)

        await updater.checkForUpdate()
        await updater.checkForUpdate()

        expect(logs).toContain('Update check failed: Error: offline')
        expect(update.install).not.toHaveBeenCalled()
        expect(check).toHaveBeenCalledTimes(2)
    })

    test('logs a failed install and downloads again on the next check', async () => {
        const update = fakeUpdate({
            install: vi.fn(async () => {
                throw new Error('locked')
            }),
        })
        const { logs, relaunch, updater } = setup(update)

        await updater.checkForUpdate()
        await updater.checkForUpdate()

        expect(logs).toContain('Update install failed: Error: locked')
        expect(relaunch).not.toHaveBeenCalled()
        expect(update.download).toHaveBeenCalledTimes(2)
    })
})
