import { Outlet } from 'react-router-dom'
import { Navbar } from './navbar.tsx'

export function Layout() {
    return (
        <div className="min-h-screen flex flex-col">
            <Navbar />
            <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 py-6">
                <Outlet />
            </main>
        </div>
    )
}
