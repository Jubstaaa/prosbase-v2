import { Worker } from 'bullmq'
import { db, champions, championSkills, items, runes, perks } from '@prosbase/db'
import { eq } from 'drizzle-orm'
import { getLatestVersion, getChampionsData, getItemsData, getRunesData } from '@prosbase/riot-api'
import { redis } from '../redis.ts'

const LAST_VERSION_KEY = 'prosbase:last_ddragon_version'

export const gameDataSyncWorker = new Worker(
    'game-data-sync',
    async () => {
        console.log('[GameDataSync] Checking for new patch')

        const latestVersion = await getLatestVersion()
        const lastVersion = await redis.get(LAST_VERSION_KEY)

        if (lastVersion === latestVersion) {
            console.log(`[GameDataSync] Already on latest version: ${latestVersion}`)
            return
        }

        console.log(`[GameDataSync] New version detected: ${lastVersion ?? 'none'} → ${latestVersion}`)

        const champData = await getChampionsData(latestVersion)
        for (const [, champ] of Object.entries(champData)) {
            const champId = parseInt(champ.key)
            await db
                .insert(champions)
                .values({
                    id: champId,
                    slug: champ.id,
                    name: champ.name,
                    image: champ.image.full,
                    class: champ.tags[0] ?? null,
                })
                .onConflictDoUpdate({
                    target: champions.id,
                    set: {
                        slug: champ.id,
                        name: champ.name,
                        image: champ.image.full,
                        class: champ.tags[0] ?? null,
                    },
                })
        }
        console.log(`[GameDataSync] Synced ${Object.keys(champData).length} champions`)

        const itemData = await getItemsData(latestVersion)
        for (const [id, item] of Object.entries(itemData)) {
            await db
                .insert(items)
                .values({
                    id: parseInt(id),
                    name: item.name,
                    description: item.description,
                    image: item.image.full,
                })
                .onConflictDoUpdate({
                    target: items.id,
                    set: {
                        name: item.name,
                        description: item.description,
                        image: item.image.full,
                    },
                })
        }
        console.log(`[GameDataSync] Synced ${Object.keys(itemData).length} items`)

        const runeData = await getRunesData(latestVersion)
        for (const tree of runeData) {
            await db
                .insert(runes)
                .values({
                    id: tree.id,
                    name: tree.name,
                    image: tree.icon,
                })
                .onConflictDoUpdate({
                    target: runes.id,
                    set: { name: tree.name, image: tree.icon },
                })

            let order = 0
            for (const slot of tree.slots) {
                for (const perk of slot.runes) {
                    await db
                        .insert(perks)
                        .values({
                            id: perk.id,
                            runeId: tree.id,
                            image: perk.icon,
                            order: order++,
                        })
                        .onConflictDoUpdate({
                            target: perks.id,
                            set: { runeId: tree.id, image: perk.icon, order: order - 1 },
                        })
                }
            }
        }
        console.log(`[GameDataSync] Synced ${runeData.length} rune trees`)

        await redis.set(LAST_VERSION_KEY, latestVersion)
        console.log(`[GameDataSync] Complete. Version: ${latestVersion}`)
    },
    { connection: redis, concurrency: 1 },
)
