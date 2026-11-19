import type { DownloadEvent, Update } from '@tauri-apps/plugin-updater'

export type PendingUpdate = Pick<Update, 'version' | 'download' | 'install'>

interface UpdaterDeps {
    check: () => Promise<PendingUpdate | null>
    relaunch: () => Promise<void>
    // Installing closes the app, so it must wait while a stream is on air.
    isStreaming: () => boolean
    log: (message: string) => void
}

export const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

function formatMegabytes(bytes: number): string {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

// Downloads as soon as an update appears, but installs only between streams.
export class AutoUpdater {
    private ready: PendingUpdate | null = null
    private checking = false
    private installing = false
    private deferralLogged = false

    constructor(private readonly deps: UpdaterDeps) {}

    async checkForUpdate(): Promise<void> {
        if (this.ready || this.checking) return
        this.checking = true
        try {
            const update = await this.deps.check()
            if (!update) return

            this.deps.log(`Update ${update.version} found, downloading...`)
            await update.download((event: DownloadEvent) => {
                if (event.event === 'Started' && event.data.contentLength) {
                    this.deps.log(`Downloading update (${formatMegabytes(event.data.contentLength)})`)
                }
            })
            this.deps.log(`Update ${update.version} downloaded`)
            this.ready = update
        } catch (err) {
            this.deps.log(`Update check failed: ${err}`)
        } finally {
            this.checking = false
        }
        await this.installWhenIdle()
    }

    async installWhenIdle(): Promise<void> {
        const update = this.ready
        if (!update || this.installing) return

        if (this.deps.isStreaming()) {
            if (!this.deferralLogged) this.deps.log(`Update ${update.version} will install after the stream manager stops`)
            this.deferralLogged = true
            return
        }

        this.installing = true
        try {
            this.deps.log(`Installing update ${update.version}, the app will restart`)
            await update.install()
            await this.deps.relaunch()
        } catch (err) {
            // Dropping the download makes the next check fetch a fresh copy.
            this.ready = null
            this.deferralLogged = false
            this.deps.log(`Update install failed: ${err}`)
        } finally {
            this.installing = false
        }
    }
}
