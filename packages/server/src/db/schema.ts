import type { BackgroundGradient, BackgroundType, TextAlign } from "@worship-presenter/core";
import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";

export const themes = sqliteTable("themes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  backgroundType: text("background_type").$type<BackgroundType>().notNull(),
  backgroundColor: text("background_color"),
  backgroundGradient: text("background_gradient", { mode: "json" }).$type<BackgroundGradient | null>(),
  backgroundImage: text("background_image"),
  fontFamily: text("font_family").notNull(),
  fontSize: integer("font_size").notNull(),
  fontColor: text("font_color").notNull(),
  textAlign: text("text_align").$type<TextAlign>().notNull(),
  isDefault: integer("is_default", { mode: "boolean" }).notNull().default(false)
});
