import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { notifyManager } from '@tanstack/react-query'

GlobalRegistrator.register({
    settings: {
        disableJavaScriptFileLoading: true,
        handleDisabledFileLoadingAsSuccess: true,
    },
    url: 'https://prosbase.test/',
    width: 390,
})

notifyManager.setScheduler(queueMicrotask)
