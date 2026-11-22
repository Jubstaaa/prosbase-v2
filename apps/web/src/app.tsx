import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { createRoutes } from './app-routes.tsx'
import { retireServerShell } from './lib/server-shell.ts'

export function App() {
    const queryClient = useQueryClient()
    // Created once per app: route loaders prefetch into the same cache the pages read.
    const [router] = useState(() => createBrowserRouter(createRoutes(queryClient)))
    // After the first commit React's opaque layout covers the server shell, which can then go.
    useEffect(() => retireServerShell(), [])

    return (
        <div className="bg-background">
            <RouterProvider router={router} />
        </div>
    )
}
