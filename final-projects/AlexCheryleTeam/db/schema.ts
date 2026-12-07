import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
export const accounts=sqliteTable("accounts",{codeHash:text("code_hash").primaryKey(),data:text("data").notNull(),revision:integer("revision").notNull().default(0),updatedAt:integer("updated_at").notNull()});
