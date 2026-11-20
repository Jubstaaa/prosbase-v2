import { Link } from 'react-router-dom'

interface LogoProps {
    onNavigate?: () => void
}

export function Logo({ onNavigate }: LogoProps) {
    return (
        <Link to="/" onClick={onNavigate} className="flex items-center group">
            <img
                src="/logo.svg"
                alt="Prosbase"
                width={164}
                height={50}
                className="h-9 w-auto group-hover:scale-105 transition-transform duration-500 drop-shadow-[0_0_10px_rgba(173,92,255,0.3)]"
            />
        </Link>
    )
}
