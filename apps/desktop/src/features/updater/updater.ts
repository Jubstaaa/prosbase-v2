import type { DownloadEvent, Update } from '@tauri-apps/plugin-updater'

export type PendingUpdate = Pick<Update, 'download' | 'install' | 'version'>

export type RunEnd = 'auth-expired' | 'connect-failed' | 'stopped'

interface UpdaterDeps {
    check: () => Promise<null | PendingUpdate>
    log: (message: string) => void
    relaunch: () => Promise<void>
}

export const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

export class AutoUpdater {
    private checking = false
    private deferralLogged = false
    private installAllowed = true
    private installing = false
    private ready: null | PendingUpdate = null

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
                    this.deps.log(
                        `Downloading update (${formatMegabytes(event.data.contentLength)})`
                    )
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

    async runEnded(reason: RunEnd): Promise<void> {
        if (reason !== 'stopped') return
        this.installAllowed = true
        await this.installIfAllowed()
    }

    streamStarted(): void {
        this.installAllowed = false
    }

    private async installIfAllowed(): Promise<void> {
        const update = this.ready
        if (!update || this.installing) return

        if (!this.installAllowed) {
            if (!this.deferralLogged)
                this.deps.log(
                    `Update ${update.version} will install after you press Stop`
                )
            this.deferralLogged = true
            return
        }

        this.installing = true
        try {
            this.deps.log(
                `Installing update ${update.version}, the app will restart`
            )
            await update.install()
            await this.deps.relaunch()
        } catch (err) {
            this.ready = null
            this.deferralLogged = false
            this.deps.log(`Update install failed: ${String(err)}`)
        } finally {
            this.installing = false
        }
    }
}

function formatMegabytes(bytes: number): string {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
