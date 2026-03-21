import { pgTable, serial, varchar, integer, text, boolean, timestamp } from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'

export const champions = pgTable('champions', {
    id: integer('id').primaryKey(),
    slug: varchar('slug', { length: 50 }),
    name: varchar('name', { length: 50 }).notNull(),
    image: varchar('image', { length: 255 }),
    class: varchar('class', { length: 50 }),
})

export const championSkills = pgTable('champion_skills', {
    id: serial('id').primaryKey(),
    image: varchar('image', { length: 255 }),
    championId: integer('champion_id').references(() => champions.id, { onDelete: 'cascade' }).notNull(),
})

export const items = pgTable('items', {
    id: integer('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description').notNull(),
    image: varchar('image', { length: 255 }),
})

export const runes = pgTable('runes', {
    id: integer('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    image: varchar('image', { length: 255 }),
    color: varchar('color', { length: 50 }),
})

export const perks = pgTable('perks', {
    id: integer('id').primaryKey(),
    runeId: integer('rune_id').references(() => runes.id),
    image: varchar('image', { length: 255 }),
    order: integer('order'),
})

export const seasons = pgTable('seasons', {
    id: integer('id').primaryKey(),
    name: varchar('name', { length: 50 }),
    order: integer('order'),
})

export const splits = pgTable('splits', {
    id: integer('id').primaryKey(),
    name: varchar('name', { length: 50 }),
    order: integer('order'),
    seasonId: integer('season_id').references(() => seasons.id, { onDelete: 'cascade' }).notNull(),
    currentSplit: boolean('current_split').default(false).notNull(),
})

export const users = pgTable('users', {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }),
    email: varchar('email', { length: 255 }).unique(),
    admin: boolean('admin').default(false).notNull(),
    password: varchar('password', { length: 255 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at'),
})

export const championsRelations = relations(champions, ({ many }) => ({
    skills: many(championSkills),
}))

export const championSkillsRelations = relations(championSkills, ({ one }) => ({
    champion: one(champions, { fields: [championSkills.championId], references: [champions.id] }),
}))

export const perksRelations = relations(perks, ({ one }) => ({
    rune: one(runes, { fields: [perks.runeId], references: [runes.id] }),
}))

export const runesRelations = relations(runes, ({ many }) => ({
    perks: many(perks),
}))

export const splitsRelations = relations(splits, ({ one }) => ({
    season: one(seasons, { fields: [splits.seasonId], references: [seasons.id] }),
}))

export const seasonsRelations = relations(seasons, ({ many }) => ({
    splits: many(splits),
}))
