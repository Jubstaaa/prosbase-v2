import { PassThrough } from 'node:stream'
import ExcelJS from 'exceljs'
import type { Context } from 'hono'
import { stream } from 'hono/streaming'

export interface XlsxColumn {
    header: string
    key: string
    width?: number
}

// Streams rows into an .xlsx download so a 65k-row export never sits in memory whole.
export function xlsxResponse(c: Context, fileName: string, columns: XlsxColumn[], rows: Iterable<Record<string, unknown>>) {
    c.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    c.header('Content-Disposition', `attachment; filename="${fileName}"`)
    c.header('Cache-Control', 'no-store')

    return stream(c, async (output) => {
        const zip = new PassThrough()
        const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: zip, useStyles: true })
        const sheet = workbook.addWorksheet('Export')
        sheet.columns = columns
        sheet.getRow(1).font = { bold: true }

        const written = (async () => {
            for (const row of rows) sheet.addRow(row).commit()
            sheet.commit()
            await workbook.commit()
        })()

        for await (const chunk of zip) await output.write(chunk)
        await written
    })
}
