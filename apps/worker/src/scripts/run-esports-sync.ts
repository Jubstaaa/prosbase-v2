import { runEsportsSync } from '../leaguepedia/esports-sync.ts'

async function main() {
    await runEsportsSync()
    process.exit(0)
}

main().catch((err) => {
    console.error(err?.stack || err?.message || err)
    process.exit(1)
})
