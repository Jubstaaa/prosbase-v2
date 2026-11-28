import { z } from 'zod'

const optionalText = (max: number) =>
    z
        .string()
        .trim()
        .max(max)
        .optional()
        .transform(value => value || null)

export const profileRequestSchema = z.object({
    discord: optionalText(64),
    ghostName: optionalText(64),
    note: optionalText(1000),
    role: z
        .enum(['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'])
        .optional()
        .transform(value => value ?? null),
    rosterName: z.string().trim().min(1).max(64),
    socialLinks: optionalText(1000),
})
