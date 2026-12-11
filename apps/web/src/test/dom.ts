import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { notifyManager } from '@tanstack/react-query'
import { vi } from 'vitest'

GlobalRegistrator.register({
    settings: {
        disableJavaScriptFileLoading: true,
        handleDisabledFileLoadingAsSuccess: true,
    },
    url: 'https://prosbase.test/',
    width: 390,
})
notifyManager.setScheduler(queueMicrotask)
vi.stubGlobal('jest', { advanceTimersByTime: vi.advanceTimersByTime.bind(vi) })
