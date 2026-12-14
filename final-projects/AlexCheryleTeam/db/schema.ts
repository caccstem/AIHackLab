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

export const competitions=sqliteTable('competitions',{
 id:text('id').primaryKey(),pairKey:text('pair_key').notNull(),
 challengerHash:text('challenger_hash').notNull().references(()=>accounts.codeHash,{onDelete:'cascade'}),
 opponentHash:text('opponent_hash').notNull().references(()=>accounts.codeHash,{onDelete:'cascade'}),
 clientId:text('client_id').notNull(),lesson:integer('lesson').notNull(),questions:text('questions').notNull(),
 status:text('status').notNull().default('pending'),createdAt:integer('created_at').notNull(),
},table=>[uniqueIndex('competitions_client_unique').on(table.challengerHash,table.clientId),index('competitions_challenger').on(table.challengerHash,table.createdAt),index('competitions_opponent').on(table.opponentHash,table.createdAt)]);
export const competitionRuns=sqliteTable('competition_runs',{
 runKey:text('run_key').primaryKey(),competitionId:text('competition_id').notNull().references(()=>competitions.id,{onDelete:'cascade'}),
 playerHash:text('player_hash').notNull().references(()=>accounts.codeHash,{onDelete:'cascade'}),
 nextIndex:integer('next_index').notNull().default(0),score:integer('score').notNull().default(0),correct:integer('correct').notNull().default(0),
 elapsedMs:integer('elapsed_ms').notNull().default(0),currentStartedAt:integer('current_started_at'),finishedAt:integer('finished_at'),answers:text('answers').notNull().default('[]'),
},table=>[index('competition_runs_match').on(table.competitionId)]);
