import { cn } from '@/lib/utils.ts'

interface RoleIconProps {
    role?: string | null
    className?: string
    width?: number | string
    height?: number | string
}

export function RoleIcon({ role, className, width = 16, height = 16 }: RoleIconProps) {
    const iconClassName = cn("fill-[#FAFAFA]", className)
    const r = role?.toLowerCase()

    if (r === 'top') {
        return (
            <svg width={width} height={height} viewBox="0 0 16 16" fill="none" className={iconClassName} xmlns="http://www.w3.org/2000/svg">
                <path opacity="0.5" fillRule="evenodd" clipRule="evenodd" d="M10.4613 6.1538H6.15357V10.4615H10.4613V6.1538ZM13.5382 4.30765V13.5384H4.31603L1.85449 15.9999H15.9997V1.85596L13.5382 4.30765Z" fill="currentColor"/>
                <path d="M0 0L0.00184602 14.7969L3.07692 11.6923V3.07692H11.6923L14.7969 0.00184602L0 0Z" fill="currentColor"/>
            </svg>
        )
    }

    if (r === 'mid' || r === 'middle') {
        return (
            <svg width={width} height={height} viewBox="0 0 16 16" fill="none" className={iconClassName} xmlns="http://www.w3.org/2000/svg">
                <path opacity="0.5" fillRule="evenodd" clipRule="evenodd" d="M15.9995 5.51877L13.5331 7.98031L13.538 13.5385H7.99951L5.53797 16H15.9995V5.51877ZM7.98659 2.46154L10.4611 0H-0.000488281V10.4474L2.46105 8V2.46154H7.98782H7.98659Z" fill="currentColor"/>
                <path d="M12.9226 0L-0.000488281 12.9231V16H3.07643L15.9995 3.07692V0H12.9226Z" fill="currentColor"/>
            </svg>
        )
    }

    if (r === 'jungle') {
        return (
            <svg width={width} height={height} viewBox="0 0 15 16" fill="none" className={iconClassName} xmlns="http://www.w3.org/2000/svg">
                <path fillRule="evenodd" clipRule="evenodd" d="M11.6308 0C10.4522 1.88571 8.78012 3.91486 7.77268 6.55371C8.20601 7.58 8.56983 8.63606 8.86154 9.71429C9.01436 9.13244 9.19928 8.56008 9.41538 8C9.41538 5.156 10.4433 3.01543 11.6308 0ZM4.98462 9.71429C4.16049 7.15029 2.34831 5.73371 0 4.57143C2.14228 6.36343 2.44911 8.86857 2.76923 11.4286L4.84228 13.3211C5.65754 14.2383 6.93803 15.6863 7.2 16C9.72277 10.6029 5.33575 4.11429 2.76923 0C4.248 3.756 5.38172 5.90971 4.98462 9.71429ZM9.41538 12.5714C9.43959 12.952 9.43959 13.3337 9.41538 13.7143L11.6308 11.4286C11.9509 8.86857 12.2577 6.36343 14.4 4.57143C11.4713 6.02114 10.0434 9.05943 9.41538 12.5714Z" fill="currentColor"/>
            </svg>
        )
    }

    if (r === 'adc' || r === 'bottom' || r === 'bot') {
        return (
            <svg width={width} height={height} viewBox="0 0 16 16" fill="none" className={iconClassName} xmlns="http://www.w3.org/2000/svg">
                <path opacity="0.5" fillRule="evenodd" clipRule="evenodd" d="M5.53797 9.84615H9.84566V5.53846H5.53797V9.84615ZM-0.000488281 0V14.144L2.43336 11.6825L2.46105 2.46154H11.6832L14.1447 0H-0.000488281Z" fill="currentColor"/>
                <path d="M15.9977 1.20312L12.9226 4.30774V12.9231H4.30725L1.20264 15.9982L15.9996 16L15.9977 1.20312Z" fill="currentColor"/>
            </svg>
        )
    }

    if (r === 'support' || r === 'utility') {
        return (
            <svg width={width} height={height} viewBox="0 0 20 16" fill="none" className={iconClassName} xmlns="http://www.w3.org/2000/svg">
                <path fillRule="evenodd" clipRule="evenodd" d="M15.2941 5.71429C17.3735 5.71429 20 3.42857 20 3.42857H13.5294L11.7647 5.14286L12.9412 9.14286L15.8824 8L14.1176 5.71429H15.2941ZM12.9412 1.14286L12.2512 0H7.68353L7.05882 1.14286L10 4.57143L12.9412 1.14286ZM10 6.28571L9.41177 5.71429L7.64706 14.2857L10 16L12.3529 14.2857L10.5882 5.71429L10 6.28571ZM6.47059 3.42857H0C0 3.42857 2.62647 5.71429 4.70588 5.71429H5.88235L4.11765 8L7.05882 9.14286L8.23529 5.14286L6.47059 3.42857Z" fill="currentColor"/>
            </svg>
        )
    }

    if (r === 'coach' || r === 'analyst') {
        return (
            <svg width={width} height={height} viewBox="0 0 16 16" fill="none" className={iconClassName} xmlns="http://www.w3.org/2000/svg">
                <path d="M4.5 2.5A1.5 1.5 0 0 0 3 4v8a1.5 1.5 0 0 0 1.5 1.5h7A1.5 1.5 0 0 0 13 12V4a1.5 1.5 0 0 0-1.5-1.5h-7Z" fill="currentColor" opacity="0.35"/>
                <path d="M5 5.25C5 4.83579 5.33579 4.5 5.75 4.5h4.5c.4142 0 .75.33579.75.75S10.6642 6 10.25 6h-4.5A.75.75 0 0 1 5 5.25Zm0 2.75c0-.41421.33579-.75.75-.75h4.5c.4142 0 .75.33579.75.75S10.6642 8.75 10.25 8.75h-4.5A.75.75 0 0 1 5 8Zm0 2.75c0-.4142.33579-.75.75-.75h2.5c.41421 0 .75.3358.75.75s-.33579.75-.75.75h-2.5A.75.75 0 0 1 5 10.75Z" fill="currentColor"/>
            </svg>
        )
    }

    if (r === 'manager' || r === 'owner') {
        return (
            <svg width={width} height={height} viewBox="0 0 16 16" fill="none" className={iconClassName} xmlns="http://www.w3.org/2000/svg">
                <path d="M8 1.5 2.5 4.5V6c0 3.5406 2.29712 6.7479 5.5 7.75 3.2029-1.0021 5.5-4.2094 5.5-7.75V4.5L8 1.5Z" fill="currentColor" opacity="0.35"/>
                <path d="M8 4.25 8.77254 5.81598 10.5 6.06722 9.25 7.28505 9.54508 9.00448 8 8.19298 6.45492 9.00448 6.75 7.28505 5.5 6.06722 7.22746 5.81598 8 4.25Z" fill="currentColor"/>
            </svg>
        )
    }

    if (r === 'streamer' || r === 'caster' || r === 'broadcast talent' || r === 'journalist') {
        return (
            <svg width={width} height={height} viewBox="0 0 16 16" fill="none" className={iconClassName} xmlns="http://www.w3.org/2000/svg">
                <path d="M3.5 4.25A1.75 1.75 0 0 0 1.75 6v4c0 .9665.7835 1.75 1.75 1.75h5A1.75 1.75 0 0 0 10.25 10V6A1.75 1.75 0 0 0 8.5 4.25h-5Z" fill="currentColor" opacity="0.35"/>
                <path d="M10.5 7.16385c0-.61152.6597-.99627 1.1927-.69564l2.75 1.55078a.79724.79724 0 0 1 0 1.39002l-2.75 1.55079c-.533.3006-1.1927-.0842-1.1927-.6957V7.16385Z" fill="currentColor"/>
                <path d="M5.25 6.5c0-.41421.33579-.75.75-.75h.0078c.41421 0 .75.33579.75.75v.0078a.75.75 0 0 1-.75.75H6A.75.75 0 0 1 5.25 6.5078V6.5ZM4.25 8.75c0-.4142.33579-.75.75-.75h2c.41421 0 .75.3358.75.75s-.33579.75-.75.75H5a.75.75 0 0 1-.75-.75Z" fill="currentColor"/>
            </svg>
        )
    }

    if (r === 'substitute' || r === 'sub') {
        return (
            <svg width={width} height={height} viewBox="0 0 16 16" fill="none" className={iconClassName} xmlns="http://www.w3.org/2000/svg">
                <path d="M8 2.25A3.25 3.25 0 1 0 8 8.75a3.25 3.25 0 0 0 0-6.5Z" fill="currentColor" opacity="0.35"/>
                <path d="M3.25 13a4.75 4.75 0 1 1 9.5 0v.25h-9.5V13Z" fill="currentColor" opacity="0.35"/>
                <path d="M11.75 4.5a.75.75 0 0 1 .75-.75h1v-1a.75.75 0 0 1 1.5 0v1h1a.75.75 0 0 1 0 1.5h-1v1a.75.75 0 0 1-1.5 0v-1h-1a.75.75 0 0 1-.75-.75Z" fill="currentColor"/>
            </svg>
        )
    }

    return null
}
