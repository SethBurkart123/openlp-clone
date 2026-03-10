import type { BackgroundGradient, BackgroundType, TextAlign } from "@worship-presenter/core";
import { sql } from "drizzle-orm";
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

export const services = sqliteTable("services", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  createdAt: integer("created_at")
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  updatedAt: integer("updated_at")
    .notNull()
    .default(sql`(unixepoch() * 1000)`)
});

export const serviceItems = sqliteTable("service_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  serviceId: integer("service_id")
    .notNull()
    .references(() => services.id, { onDelete: "cascade" }),
  pluginType: text("plugin_type").notNull(),
  contentId: text("content_id").notNull(),
  order: integer("order").notNull(),
  themeId: integer("theme_id").references(() => themes.id, { onDelete: "set null" })
});

export const customSlideSets = sqliteTable("custom_slide_sets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  createdAt: integer("created_at")
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  updatedAt: integer("updated_at")
    .notNull()
    .default(sql`(unixepoch() * 1000)`)
});

export const customSlides = sqliteTable("custom_slides", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  setId: integer("set_id")
    .notNull()
    .references(() => customSlideSets.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  order: integer("order").notNull()
});

export const songs = sqliteTable("songs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  author: text("author"),
  key: text("key"),
  copyright: text("copyright"),
  createdAt: integer("created_at")
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  updatedAt: integer("updated_at")
    .notNull()
    .default(sql`(unixepoch() * 1000)`)
});

export const imageGroups = sqliteTable("image_groups", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  createdAt: integer("created_at")
    .notNull()
    .default(sql`(unixepoch() * 1000)`)
});

export const images = sqliteTable("images", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  filename: text("filename").notNull(),
  path: text("path").notNull(),
  groupId: integer("group_id").references(() => imageGroups.id, { onDelete: "set null" }),
  createdAt: integer("created_at")
    .notNull()
    .default(sql`(unixepoch() * 1000)`)
});

export const mediaFiles = sqliteTable("media_files", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  filename: text("filename").notNull(),
  path: text("path").notNull(),
  mimeType: text("mime_type").notNull(),
  duration: integer("duration"),
  createdAt: integer("created_at")
    .notNull()
    .default(sql`(unixepoch() * 1000)`)
});

export const screens = sqliteTable("screens", {
  screenId: text("screen_id").primaryKey(),
  screenName: text("screen_name").notNull(),
  assignedTemplate: text("assigned_template").notNull(),
  displayNumber: integer("display_number").notNull()
});

export const songSections = sqliteTable("song_sections", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  songId: integer("song_id")
    .notNull()
    .references(() => songs.id, { onDelete: "cascade" }),
  type: text("type", {
    enum: ["verse", "chorus", "bridge", "pre-chorus", "tag", "intro", "outro"]
  }).notNull(),
  label: text("label").notNull(),
  lyrics: text("lyrics").notNull(),
  order: integer("order").notNull()
});

export type SongSectionType = (typeof songSections.$inferInsert)["type"];
