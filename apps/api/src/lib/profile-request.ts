import { z } from 'zod'

const optionalText = (max: number) =>
    z
        .string()
        .trim()
        .max(max)
        .optional()
        .transform((value) => value || null)

export const profileRequestSchema = z.object({
    ghostName: optionalText(64),
    rosterName: z.string().trim().min(1).max(64),
    role: z
        .enum(['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'])
        .optional()
        .transform((value) => value ?? null),
    discord: optionalText(64),
    socialLinks: optionalText(1000),
    note: optionalText(1000),
})
