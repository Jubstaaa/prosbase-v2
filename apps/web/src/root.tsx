import type { ReactNode } from 'react'

import { QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import {
    data,
    Links,
    Meta,
    Outlet,
    redirect,
    Scripts,
    useLocation,
    useMatches,
} from 'react-router'

import type { Route } from './+types/root'

import { ServerShell } from './components/layout/server-shell.tsx'
import { TooltipProvider } from './components/ui/tooltip.tsx'
import stylesheet from './index.css?url'
import {
    metaQueryKey,
    metaResponse,
    unavailableMeta,
} from './lib/document-meta.ts'
import { latestDdragonVersion } from './lib/lol/ddragon-version.server.ts'
import { ddragonQueries } from './lib/lol/ddragon.ts'
import { lookupMeta, siteUrl } from './lib/meta.server.ts'
import { getQueryClient } from './lib/query-client.ts'
import { rendersOnServer } from './routes/route-handle.ts'

export const links: Route.LinksFunction = () => [
    { href: '/logo.svg', rel: 'icon', type: 'image/svg+xml' },
    { href: 'https://static.wikia.nocookie.net', rel: 'preconnect' },
    { href: stylesheet, rel: 'stylesheet' },
]

export default function App({ loaderData }: Route.ComponentProps) {
    const { pathname } = useLocation()
    const pageRendersItself = useMatches().some(match =>
        rendersOnServer(match.handle)
    )
    const [queryClient] = useState(() => {
        const client = getQueryClient()
        client.setQueryData(metaQueryKey(pathname), loaderData.meta, {
            updatedAt: loaderData.available ? Date.now() : 0,
        })
        client.setQueryData(
            ddragonQueries.version().queryKey,
            loaderData.ddragonVersion
        )
        return client
    })

    return (
        <QueryClientProvider client={queryClient}>
            {!pageRendersItself && <ServerShell meta={loaderData.meta} />}
            <TooltipProvider delayDuration={200}>
                <div className="bg-background">
                    <Outlet />
                </div>
            </TooltipProvider>
        </QueryClientProvider>
    )
}

export function headers({ loaderHeaders }: Route.HeadersArgs) {
    return loaderHeaders
}

export function Layout({ children }: { children: ReactNode }) {
    return (
        <html className="dark" lang="en">
            <head>
                <meta charSet="UTF-8" />
                <meta
                    content="width=device-width, initial-scale=1.0"
                    name="viewport"
                />
                <Meta />
                <Links />
            </head>
            <body>
                <div className="text-foreground bg-background min-h-screen font-sans">
                    {children}
                </div>
                <Scripts />
            </body>
        </html>
    )
}

export async function loader({ url }: Route.LoaderArgs) {
    const [meta, ddragonVersion] = await Promise.all([
        lookupMeta(url.pathname),
        latestDdragonVersion(),
    ])
    const response = metaResponse(meta)

    if (response.redirect)
        return redirect(`${response.redirect}${url.search}`, 301)

    return data(
        {
            available: meta !== undefined,
            ddragonVersion,
            meta: meta ?? unavailableMeta(siteUrl, url.pathname),
        },
        { headers: response.headers, status: response.status }
    )
}

export function shouldRevalidate() {
    return false
}
