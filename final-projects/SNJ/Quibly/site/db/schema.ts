import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
export const rooms = sqliteTable('rooms', {
 id: text('id').primaryKey(),
 code: text('code').unique().notNull(),
 owner: text('owner').notNull(),
 name: text('name').notNull(),
 description: text('description').notNull(),
 notes: text('notes').notNull().default(''),
 revision: integer('revision').notNull().default(0)
});
export const members = sqliteTable('members', {
 room: text('room').notNull(), uid: text('uid').notNull()
}, t => [primaryKey({columns:[t.room,t.uid]})]);
export const questions = sqliteTable('questions', {
 id: text('id').primaryKey(), room:text('room').notNull(), uid:text('uid').notNull(),
 author:text('author').notNull(), createdAt:text('createdAt').notNull(),
 reviewEngine:integer('reviewEngine'), reviewRevision:integer('reviewRevision'), language:text('language').notNull().default('en'), translation:text('translation'),
 text:text('text').notNull(), answer:text('answer'), ai:integer('ai').default(0)
});
import { primaryKey } from 'drizzle-orm/sqlite-core';

export const devices = sqliteTable('devices', {
 room:text('room').primaryKey(), digest:text('digest').notNull().unique(),
 model:text('model').notNull(), seen:integer('seen').notNull().default(0)
});
