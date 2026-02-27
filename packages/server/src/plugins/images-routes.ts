import { mkdirSync, unlinkSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { Hono } from "hono";
import type { ImageGroupRecord, ImagesStore } from "./images-store";

const defaultMediaDirectory = resolve(process.cwd(), "data", "media", "images");

const parseFilenameFromPublicPath = (value: string): string | null => {
  if (!value.startsWith("/media/images/")) {
    return null;
  }

  const fileName = value.slice("/media/images/".length).trim();

  if (fileName.length === 0 || fileName.includes("/") || fileName.includes("\\") || fileName.includes("..")) {
    return null;
  }

  return fileName;
};

const isObjectRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null;
};

const parseString = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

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

const toPublicPath = (fileName: string): string => {
  return `/media/images/${fileName}`;
};

const normalizeMimeSubtype = (mimeType: string): string | null => {
  if (!mimeType.startsWith("image/")) {
    return null;
  }

  const subtype = mimeType.slice("image/".length).trim().toLowerCase();

  if (subtype.length === 0) {
    return null;
  }

  if (subtype === "jpeg") {
    return "jpg";
  }

  if (subtype === "svg+xml") {
    return "svg";
  }

  if (subtype === "x-icon") {
    return "ico";
  }

  if (subtype.startsWith("vnd.")) {
    return null;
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

const parseCreateGroupInput = (value: unknown): { name: string } | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const name = parseString(value.name);

  if (!name) {
    return null;
  }

  return { name };
};

const parseAssignGroupInput = (value: unknown): { groupId: string | null } | null => {
  if (!isObjectRecord(value) || !Object.hasOwn(value, "groupId")) {
    return null;
  }

  if (value.groupId === null) {
    return { groupId: null };
  }

  const parsed = parseString(value.groupId);

  if (!parsed || !/^[1-9]\d*$/.test(parsed)) {
    return null;
  }

  return {
    groupId: parsed
  };
};

const mapGroupOptions = (groups: ImageGroupRecord[]) => {
  return groups.map((group) => ({
    id: group.id,
    name: group.name,
    createdAt: group.createdAt
  }));
};

export interface CreateImagesRoutesOptions {
  imagesStore: ImagesStore;
  mediaDirectory?: string;
}

export const createImagesRoutes = (options: CreateImagesRoutesOptions): Hono => {
  const app = new Hono();
  const mediaDirectory = resolve(options.mediaDirectory ?? defaultMediaDirectory);
  mkdirSync(mediaDirectory, { recursive: true });

  app.get("/", async (c) => {
    const [images, groups] = await Promise.all([options.imagesStore.listImages(), options.imagesStore.listGroups()]);

    return c.json({
      images,
      groups: mapGroupOptions(groups)
    });
  });

  app.post("/groups", async (c) => {
    const payload = await c.req.json().catch(() => null);
    const input = parseCreateGroupInput(payload);

    if (!input) {
      return c.json({ error: "Invalid image group payload" }, 400);
    }

    const existingGroups = await options.imagesStore.listGroups();
    const normalizedName = input.name.trim().toLowerCase();

    if (existingGroups.some((group) => group.name.trim().toLowerCase() === normalizedName)) {
      return c.json({ error: "Image group already exists" }, 409);
    }

    const created = await options.imagesStore.createGroup(input);

    return c.json(created, 201);
  });

  app.post("/upload", async (c) => {
    const form = await c.req.formData().catch(() => null);

    if (!form) {
      return c.json({ error: "Invalid multipart payload" }, 400);
    }

    const maybeFile = form.get("file");

    if (!(maybeFile instanceof File)) {
      return c.json({ error: "Image file is required" }, 400);
    }

    const extension = determineExtension(maybeFile.name, maybeFile.type);

    if (!extension) {
      return c.json({ error: "Unsupported image format" }, 400);
    }

    const basename = createSafeFileName(maybeFile.name.replace(/\.[^.]+$/, ""));
    const uniqueName = `${basename || "image"}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${extension}`;
    const filePath = join(mediaDirectory, uniqueName);

    const body = await maybeFile.arrayBuffer();
    await Bun.write(filePath, body);

    const storedPath = toPublicPath(uniqueName);

    try {
      const created = await options.imagesStore.createImage({
        filename: maybeFile.name,
        path: storedPath
      });

      return c.json(created, 201);
    } catch (error) {
      try {
        unlinkSync(filePath);
      } catch {
        // Ignore cleanup failures.
      }

      return c.json({ error: error instanceof Error ? error.message : "Failed to store image metadata" }, 500);
    }
  });

  app.put("/:id/group", async (c) => {
    const imageId = parseId(c.req.param("id"));

    if (!imageId) {
      return c.json({ error: "Invalid image id" }, 400);
    }

    const payload = await c.req.json().catch(() => null);
    const input = parseAssignGroupInput(payload);

    if (!input) {
      return c.json({ error: "Invalid image group assignment payload" }, 400);
    }

    const updated = await options.imagesStore.assignImageToGroup(imageId, input.groupId);

    if (!updated) {
      return c.json({ error: "Image or group not found" }, 404);
    }

    return c.json(updated);
  });

  app.delete("/:id", async (c) => {
    const imageId = parseId(c.req.param("id"));

    if (!imageId) {
      return c.json({ error: "Invalid image id" }, 400);
    }

    const existing = await options.imagesStore.getImageById(imageId);

    if (!existing) {
      return c.json({ error: "Image not found" }, 404);
    }

    const removed = await options.imagesStore.deleteImage(imageId);

    if (!removed) {
      return c.json({ error: "Image not found" }, 404);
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

    return c.json({ ok: true, removedImageId: imageId });
  });

  return app;
};
