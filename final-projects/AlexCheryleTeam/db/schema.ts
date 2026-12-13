import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
export const accounts=sqliteTable("accounts",{codeHash:text("code_hash").primaryKey(),data:text("data").notNull(),revision:integer("revision").notNull().default(0),updatedAt:integer("updated_at").notNull()});
export const profiles=sqliteTable('profiles',{
 accountHash:text('account_hash').primaryKey().references(()=>accounts.codeHash,{onDelete:'cascade'}),
 friendCode:text('friend_code').notNull().unique(),
 nickname:text('nickname').notNull(),
});
export const friendships=sqliteTable('friendships',{
 pairKey:text('pair_key').primaryKey(),
 lowHash:text('low_hash').notNull().references(()=>accounts.codeHash,{onDelete:'cascade'}),
 highHash:text('high_hash').notNull().references(()=>accounts.codeHash,{onDelete:'cascade'}),
 senderHash:text('sender_hash').notNull().references(()=>accounts.codeHash,{onDelete:'cascade'}),
 status:text('status').notNull(),
 createdAt:integer('created_at').notNull(),
});
