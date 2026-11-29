interface OutageLog {
    error(fields: object, message: string): unknown
    info(message: string): unknown
    info(fields: object, message: string): unknown
}

export function createOutageLogger(log: OutageLog) {
    let down = false

    return {
        failed(fields: object, message: string) {
            if (down) return
            down = true
            log.error(fields, message)
        },
        worked(message: string, fields?: object) {
            if (!down) return
            down = false
            if (fields) log.info(fields, message)
            else log.info(message)
        },
    }
}
