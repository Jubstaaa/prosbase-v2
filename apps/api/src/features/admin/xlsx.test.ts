import { describe, expect, test } from 'bun:test'
import ExcelJS from 'exceljs'
import { Hono } from 'hono'

import { xlsxResponse } from './xlsx.ts'

describe('xlsxResponse', () => {
    test('streams a readable workbook with headers and rows', async () => {
        const app = new Hono().get('/export', c =>
            xlsxResponse(
                c,
                'players.xlsx',
                [
                    { header: 'Roster name', key: 'rosterName' },
                    { header: 'Accounts', key: 'accounts' },
                ],
                [
                    { accounts: 2, rosterName: 'Faker' },
                    { accounts: 4, rosterName: 'Gosu' },
                ]
            )
        )

        const res = await app.request('/export')
        expect(res.headers.get('content-disposition')).toBe(
            'attachment; filename="players.xlsx"'
        )

        const workbook = new ExcelJS.Workbook()
        await workbook.xlsx.load(await res.arrayBuffer())
        const sheet = workbook.getWorksheet('Export')!
        expect(sheet.getRow(1).values).toEqual([
            undefined,
            'Roster name',
            'Accounts',
        ])
        expect(sheet.getRow(3).values).toEqual([undefined, 'Gosu', 4])
    })
})
