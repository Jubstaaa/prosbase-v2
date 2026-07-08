import { Link } from 'react-router-dom'
import { Chip } from '@heroui/react'

export function Logo() {
    return (
        <Link to="/" className="flex flex-col items-start gap-1 group">
            <img
                src="/logo.svg"
                alt="Prosbase"
                className="h-9 w-auto group-hover:scale-105 transition-transform duration-500 drop-shadow-[0_0_10px_rgba(173,92,255,0.3)]"
            />

            <Chip
                className="bg-gradient-to-r from-[#AE6FFF] via-[#C16CFB] to-[#9B94FF] rounded-tl-none px-2 h-5 mt-1 border-none"
                size="sm"
            >
                <span className="font-semibold italic text-[9px] text-white uppercase tracking-wider">BETA TESTING</span>
            </Chip>
        </Link>
    )
}
