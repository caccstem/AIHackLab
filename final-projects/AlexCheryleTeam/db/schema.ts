import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";
export const accounts=sqliteTable("accounts",{codeHash:text("code_hash").primaryKey(),data:text("data").notNull(),revision:integer("revision").notNull().default(0),updatedAt:integer("updated_at").notNull()});
export const profiles=sqliteTable('profiles',{
 accountHash:text('account_hash').primaryKey().references(()=>accounts.codeHash,{onDelete:'cascade'}),
 friendCode:text('friend_code').notNull().unique(),
 nickname:text('nickname').notNull(),
 picture:text('picture').notNull().default('preset:cat'),
},table=>[index('profiles_picture_index').on(table.picture)]);
export const friendships=sqliteTable('friendships',{
 pairKey:text('pair_key').primaryKey(),
 lowHash:text('low_hash').notNull().references(()=>accounts.codeHash,{onDelete:'cascade'}),
 highHash:text('high_hash').notNull().references(()=>accounts.codeHash,{onDelete:'cascade'}),
 senderHash:text('sender_hash').notNull().references(()=>accounts.codeHash,{onDelete:'cascade'}),
 status:text('status').notNull(),
 createdAt:integer('created_at').notNull(),
});

export const messages=sqliteTable('messages',{
 id:integer('id').primaryKey({autoIncrement:true}),
 pairKey:text('pair_key').notNull(),
 senderHash:text('sender_hash').notNull().references(()=>accounts.codeHash,{onDelete:'cascade'}),
 clientId:text('client_id').notNull(),
 body:text('body').notNull(),
 createdAt:integer('created_at').notNull(),
},table=>[
 index('messages_pair_id').on(table.pairKey,table.id),
 index('messages_sender_time').on(table.senderHash,table.createdAt),
 uniqueIndex('messages_client_unique').on(table.pairKey,table.senderHash,table.clientId),
]);
