import type { DownloadEvent, Update } from '@tauri-apps/plugin-updater'

export type PendingUpdate = Pick<Update, 'version' | 'download' | 'install'>

interface UpdaterDeps {
    check: () => Promise<PendingUpdate | null>
    relaunch: () => Promise<void>
    log: (message: string) => void
}

// How a stream manager run ended. Only an operator Stop means nobody expects it back up.
export type RunEnd = 'stopped' | 'auth-expired' | 'connect-failed'

export const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

function formatMegabytes(bytes: number): string {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

// Installing closes the app, so it may only happen before the first Start of the session
// or after the operator pressed Stop. After a run that ended on its own (expired login,
// failed Twitch connection) the operator expects to start it again, not a restart.
export class AutoUpdater {
    private ready: PendingUpdate | null = null
    private checking = false
    private installing = false
    private installAllowed = true
    private deferralLogged = false

    constructor(private readonly deps: UpdaterDeps) {}

    streamStarted(): void {
        this.installAllowed = false
    }

    async runEnded(reason: RunEnd): Promise<void> {
        if (reason !== 'stopped') return
        this.installAllowed = true
        await this.installIfAllowed()
    }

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
            this.deps.log(`Update check failed: ${String(err)}`)
        } finally {
            this.checking = false
        }
        await this.installIfAllowed()
    }

    private async installIfAllowed(): Promise<void> {
        const update = this.ready
        if (!update || this.installing) return

        if (!this.installAllowed) {
            if (!this.deferralLogged) this.deps.log(`Update ${update.version} will install after you press Stop`)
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
            this.deps.log(`Update install failed: ${String(err)}`)
        } finally {
            this.installing = false
        }
    }
}
