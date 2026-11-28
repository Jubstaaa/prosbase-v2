import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'

import { createRoutes } from './app-routes.tsx'
import { retireServerShell } from './lib/server-shell.ts'

export function App() {
    const queryClient = useQueryClient()

    const [router] = useState(() =>
        createBrowserRouter(createRoutes(queryClient))
    )

    useEffect(() => {
        retireServerShell()
    }, [])

    return (
        <div className="bg-background">
            <RouterProvider router={router} />
        </div>
    )
}
