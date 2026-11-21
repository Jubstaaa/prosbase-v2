import { beforeEach } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'

// react-aria and HeroUI check for a DOM once, when they are first imported, and all browser test
// files share one module registry, so the DOM has to exist before any of them loads. Pages may add
// third-party <script> tags (Google Analytics); they are never fetched.
GlobalRegistrator.register({
    url: 'https://prosbase.test/',
    width: 390,
    settings: { disableJavaScriptFileLoading: true, disableCSSFileLoading: true, handleDisabledFileLoadingAsSuccess: true },
})

// The Data Dragon version is cached for the module, so without this a test passed or failed
// depending on whether an earlier file had already fetched it.
beforeEach(async () => {
    const { resetLatestVersion } = await import('@/lib/ddragon.ts')
    resetLatestVersion('15.1.1')
})
