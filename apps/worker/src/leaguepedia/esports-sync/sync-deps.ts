import type { Database } from '@prosbase/db'

import { db } from '@prosbase/db'

import { cargoExportAll, wikiFetch } from '../cargo.ts'

export interface EsportsSyncDeps {
    cargoExportAll: typeof cargoExportAll
    db: Database
    wikiFetch: typeof wikiFetch
}

export const defaultSyncDeps: EsportsSyncDeps = {
    cargoExportAll,
    db,
    wikiFetch,
}
