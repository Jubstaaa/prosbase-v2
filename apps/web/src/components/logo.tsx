import { Link } from 'react-router-dom'
import { Chip } from '@heroui/react'

export function Logo() {
    return (
        <Link to="/" className="flex flex-col items-start gap-1 group">
            <div className="flex items-center gap-3">
                {/* Original Prosbase SVG Icon */}
                <svg width="40" height="40" fill="none" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" className="group-hover:scale-110 transition-transform duration-500 drop-shadow-[0_0_10px_rgba(173,92,255,0.3)]">
                    <g id="Grid">
                        <path id="Vector" d="M30.5271 9.41646V22.0943H21.904L15.645 15.7579H24.263V9.41646H9.39089L3.13184 3.08008H24.263L30.5271 9.41646Z" fill="#FAFAFA" />
                        <path id="Vector_2" d="M22.1239 29.1781V46.0364C21.7847 46.3797 21.5902 46.5766 21.2511 46.92H14.0544C13.7153 46.5766 13.5208 46.3797 13.1816 46.0364V21.8975C13.8998 21.5946 13.9547 21.5744 14.6728 21.2715L21.8695 28.5571L22.1239 29.1831V29.1781Z" fill="#231F20" />
                        <path id="Vector_3" d="M7.92458 15.6266V46.2583L1.66553 39.9219V9.28516L7.92458 15.6215V15.6266Z" fill="#FAFAFA" />
                        <path id="Vector_4" d="M39.9034 34.1108V46.7836H27.3853V40.4472H33.6443V34.1108L27.3853 27.7744H33.6443L39.9034 34.1108Z" fill="#FAFAFA" />
                        <path id="Vector_5" d="M13.1816 46.0364L22.1239 29.1781L21.8695 28.552L14.6728 21.2715L13.1816 21.8975V46.0364Z" fill="url(#paint0_linear_logo)" />
                        <path id="Vector_6" d="M14.0544 46.9191H21.2511L22.1239 46.0355L16.0842 40.5625L13.1816 46.0355L14.0544 46.9191Z" fill="url(#paint1_linear_logo)" />
                        <path id="Vector_7" d="M16.084 40.563L22.1236 29.1777V46.0361L16.084 40.563Z" fill="url(#paint2_linear_logo)" />
                    </g>
                    <defs>
                        <linearGradient id="paint0_linear_logo" x1="7.22681" y1="40.21" x2="24.4395" y2="22.6086" gradientUnits="userSpaceOnUse">
                            <stop offset="0.35" stopColor="#AE8DFF" />
                            <stop offset="0.63" stopColor="#C16CFB" />
                            <stop offset="0.75" stopColor="#9B76FF" />
                        </linearGradient>
                        <linearGradient id="paint1_linear_logo" x1="17.6552" y1="40.5675" x2="17.6552" y2="46.9191" gradientUnits="userSpaceOnUse">
                            <stop offset="0.16" stopColor="#AEA9FF" />
                            <stop offset="0.65" stopColor="#C16CFB" />
                            <stop offset="1" stopColor="#9B94FF" />
                        </linearGradient>
                        <linearGradient id="paint2_linear_logo" x1="18.2086" y1="29.3292" x2="20.3539" y2="42.2763" gradientUnits="userSpaceOnUse">
                            <stop stopColor="#836CFB" />
                            <stop offset="0.62" stopColor="#AE6FFF" />
                            <stop offset="1" stopColor="#9B94FF" />
                        </linearGradient>
                    </defs>
                </svg>

                {/* Prosbase Text */}
                <div className="flex flex-col leading-none">
                    <span className="text-xl font-black italic text-white uppercase tracking-tighter">PROS<span className="text-brand-500">BASE</span></span>
                    <span className="text-[8px] font-bold text-white/30 uppercase tracking-[0.4em] mt-0.5 ml-0.5">Analytics</span>
                </div>
            </div>
            
            <Chip
                className="bg-gradient-to-r from-[#AE6FFF] via-[#C16CFB] to-[#9B94FF] rounded-tl-none px-2 h-5 mt-1 border-none"
                size="sm"
            >
                <span className="font-semibold italic text-[9px] text-white uppercase tracking-wider">BETA TESTING</span>
            </Chip>
        </Link>
    )
}
