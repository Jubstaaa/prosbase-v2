import { db } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { cargoExportAll, wikiFetch } from '../../cargo.ts'

export interface EsportsSyncDeps {
    db: Database
    cargoExportAll: typeof cargoExportAll
    wikiFetch: typeof wikiFetch
}

export const defaultSyncDeps: EsportsSyncDeps = { db, cargoExportAll, wikiFetch }
