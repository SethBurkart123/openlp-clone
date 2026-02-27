import { mkdirSync, unlinkSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { Hono } from "hono";
import type { MediaStore } from "./media-store";

const defaultMediaDirectory = resolve(process.cwd(), "data", "media", "media");

const parseId = (value: string): string | null => {
  if (!/^[1-9]\d*$/.test(value)) {
    return null;
  }

  return value;
};

const createSafeFileName = (value: string): string => {
  return value
    .toLowerCase()
    .replaceAll(/[^a-z0-9._-]/g, "-")
    .replaceAll(/-+/g, "-")
    .replaceAll(/^[-.]+|[-.]+$/g, "")
    .slice(0, 80);
};

const normalizeMimeSubtype = (mimeType: string): string | null => {
  const normalized = mimeType.trim().toLowerCase();

  if (!normalized.startsWith("video/") && !normalized.startsWith("audio/")) {
    return null;
  }

  const subtype = normalized.split("/")[1] ?? "";

  if (subtype.length === 0) {
    return null;
  }

  if (subtype === "mpeg") {
    return "mp3";
  }

  if (!/^[a-z0-9.+-]+$/.test(subtype)) {
    return null;
  }

  return subtype;
};

const determineExtension = (fileName: string, mimeType: string): string | null => {
  const subtype = normalizeMimeSubtype(mimeType);

  if (subtype) {
    return `.${subtype}`;
  }

  const fromFileName = extname(fileName).trim().toLowerCase();

  if (fromFileName.length > 1 && /^[a-z0-9.]+$/.test(fromFileName)) {
    return fromFileName;
  }

  return null;
};

const inferMimeTypeFromExtension = (fileName: string): string | null => {
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".mp4")) {
    return "video/mp4";
  }

  if (lower.endsWith(".webm")) {
    return "video/webm";
  }

  if (lower.endsWith(".mov")) {
    return "video/quicktime";
  }

  if (lower.endsWith(".mp3")) {
    return "audio/mpeg";
  }

  if (lower.endsWith(".wav")) {
    return "audio/wav";
  }

  if (lower.endsWith(".ogg")) {
    return "audio/ogg";
  }

  if (lower.endsWith(".m4a")) {
    return "audio/mp4";
  }

  return null;
};

const parseDurationFromForm = (value: FormDataEntryValue | null): number | null => {
  if (value === null) {
    return null;
  }

  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return null;
  }

  const parsed = Number.parseInt(trimmed, 10);

  if (!Number.isInteger(parsed) || parsed < 0) {
    return null;
  }

  return parsed;
};

const parseFilenameFromPublicPath = (value: string): string | null => {
  if (!value.startsWith("/media/media/")) {
    return null;
  }

  const fileName = value.slice("/media/media/".length).trim();

  if (fileName.length === 0 || fileName.includes("/") || fileName.includes("\\") || fileName.includes("..")) {
    return null;
  }

  return fileName;
};

interface CreateMediaRoutesOptions {
  mediaStore: MediaStore;
  mediaDirectory?: string;
}

export const createMediaRoutes = (options: CreateMediaRoutesOptions): Hono => {
  const app = new Hono();
  const mediaDirectory = resolve(options.mediaDirectory ?? defaultMediaDirectory);
  mkdirSync(mediaDirectory, { recursive: true });

  app.get("/", async (c) => {
    const media = await options.mediaStore.listMediaFiles();

    return c.json({
      media
    });
  });

  app.post("/upload", async (c) => {
    const form = await c.req.formData().catch(() => null);

    if (!form) {
      return c.json({ error: "Invalid multipart payload" }, 400);
    }

    const maybeFile = form.get("file");

    if (!(maybeFile instanceof File)) {
      return c.json({ error: "Media file is required" }, 400);
    }

    const mimeType = maybeFile.type.trim().length > 0 ? maybeFile.type : inferMimeTypeFromExtension(maybeFile.name);

    if (!mimeType || (!mimeType.startsWith("video/") && !mimeType.startsWith("audio/"))) {
      return c.json({ error: "Unsupported media format" }, 400);
    }

    const extension = determineExtension(maybeFile.name, mimeType);

    if (!extension) {
      return c.json({ error: "Unsupported media format" }, 400);
    }

    const basename = createSafeFileName(maybeFile.name.replace(/\.[^.]+$/, ""));
    const uniqueName = `${basename || "media"}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${extension}`;
    const filePath = join(mediaDirectory, uniqueName);

    const body = await maybeFile.arrayBuffer();
    await Bun.write(filePath, body);

    const storedPath = `/media/media/${uniqueName}`;
    const duration = parseDurationFromForm(form.get("duration"));

    try {
      const created = await options.mediaStore.createMediaFile({
        filename: maybeFile.name,
        path: storedPath,
        mimeType,
        ...(duration !== null ? { duration } : {})
      });

      return c.json(created, 201);
    } catch (error) {
      try {
        unlinkSync(filePath);
      } catch {
        // Ignore cleanup failure.
      }

      return c.json({ error: error instanceof Error ? error.message : "Failed to store media metadata" }, 500);
    }
  });

  app.delete("/:id", async (c) => {
    const mediaId = parseId(c.req.param("id"));

    if (!mediaId) {
      return c.json({ error: "Invalid media id" }, 400);
    }

    const existing = await options.mediaStore.getMediaFileById(mediaId);

    if (!existing) {
      return c.json({ error: "Media not found" }, 404);
    }

    const removed = await options.mediaStore.deleteMediaFile(mediaId);

    if (!removed) {
      return c.json({ error: "Media not found" }, 404);
    }

    const fileName = parseFilenameFromPublicPath(existing.path);

    if (fileName) {
      const diskPath = join(mediaDirectory, fileName);

      try {
        unlinkSync(diskPath);
      } catch {
        // Ignore missing files.
      }
    }

    return c.json({ ok: true, removedMediaId: mediaId });
  });

  return app;
};
