interface ErrorMessageProps {
    message?: string
}

export function ErrorMessage({ message = 'Something went wrong' }: ErrorMessageProps) {
    return (
        <div className="flex items-center justify-center py-20">
            <p className="text-red-400 text-sm">{message}</p>
        </div>
    )
}
