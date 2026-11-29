import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { notifyManager } from '@tanstack/react-query'
import { beforeEach } from 'bun:test'

GlobalRegistrator.register({
    settings: {
        disableJavaScriptFileLoading: true,
        handleDisabledFileLoadingAsSuccess: true,
    },
    url: 'https://prosbase.test/',
    width: 390,
})

beforeEach(async () => {
    const { resetLatestVersion } = await import('@/lib/lol/ddragon.ts')
    resetLatestVersion('15.1.1')
})

notifyManager.setScheduler(queueMicrotask)
