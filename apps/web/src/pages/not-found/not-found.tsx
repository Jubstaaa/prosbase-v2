import { Link } from 'react-router'

export function NotFoundPage() {
    return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6">
            <div className="text-8xl font-bold opacity-10">404</div>
            <div className="flex flex-col items-center gap-2">
                <h1 className="text-xl font-bold">Page Not Found</h1>
                <p className="text-sm opacity-50">
                    The page you are looking for does not exist.
                </p>
            </div>
            <Link
                className="px-6 py-3 bg-brand-700 rounded-lg text-sm font-bold hover:bg-brand-800 transition-colors"
                to="/">
                Go Home
            </Link>
        </div>
    )
}
