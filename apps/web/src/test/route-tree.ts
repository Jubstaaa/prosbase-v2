import type { RouteConfigEntry } from '@react-router/dev/routes'
import type { ComponentType } from 'react'
import type { LoaderFunction, RouteObject } from 'react-router'

import routes from '@/routes.ts'

interface RouteModule {
    clientLoader?: LoaderFunction
    default?: ComponentType
    ErrorBoundary?: ComponentType
    HydrateFallback?: ComponentType
}

export function routeObjects(
    entries: RouteConfigEntry[] = routes
): RouteObject[] {
    return entries.map(entry => {
        const shared = {
            id: entry.id ?? entry.file,
            lazy: async () => {
                const module = (await import(`../${entry.file}`)) as RouteModule
                return {
                    Component: module.default ?? null,
                    ErrorBoundary: module.ErrorBoundary ?? null,
                    HydrateFallback: module.HydrateFallback ?? null,
                    loader: module.clientLoader ?? false,
                }
            },
        }
        if (entry.index) return { ...shared, index: true }
        return {
            ...shared,
            children: routeObjects(entry.children ?? []),
            ...(entry.path === undefined ? {} : { path: entry.path }),
        }
    })
}
