import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import type { ResolvedSlide } from "@worship-presenter/core";
import type { PluginManager } from "../plugin-manager";
import type { CustomSlidesStore } from "../plugins/custom-slides-store";
import type { SongsStore } from "../plugins/songs-store";
import type { ServiceItemRecord, ServiceStore, ServiceWithItems } from "./store";
import type { ThemeStore } from "../themes/store";

const isObjectRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null;
};

const parseCustomSlidesId = (contentId: string): string | null => {
  const trimmed = contentId.trim();

  if (/^[1-9]\d*$/.test(trimmed)) {
    return trimmed;
  }

  const prefixed = trimmed.match(/^custom-slides:(\d+)$/);
  return prefixed?.[1] ?? null;
};

const parseSongId = (contentId: string): string | null => {
  const trimmed = contentId.trim();

  if (/^[1-9]\d*$/.test(trimmed)) {
    return trimmed;
  }

  const prefixed = trimmed.match(/^songs:(\d+)$/);
  return prefixed?.[1] ?? null;
};

const readString = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const slugify = (value: string): string => {
  const normalized = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized.length > 0 ? normalized : "service";
};

const toTimestamp = (date: Date): string => {
  const pad = (value: number) => String(value).padStart(2, "0");

  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
};

const toContentKey = (pluginType: string, contentId: string): string => {
  return `${pluginType}:${contentId}`;
};

const buildFallbackTitle = (pluginType: string, contentId: string): string => {
  return `${pluginType} • ${contentId}`;
};

const inferTitleFromMetadata = (metadata: unknown): string | null => {
  if (!isObjectRecord(metadata)) {
    return null;
  }

  for (const key of ["title", "songTitle", "name"]) {
    const candidate = metadata[key];

    if (typeof candidate === "string" && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }

  return null;
};

const ensureSerializableMetadata = (value: unknown): unknown => {
  if (value === undefined) {
    return null;
  }

  if (value === null) {
    return null;
  }

  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((entry) => ensureSerializableMetadata(entry));
  }

  if (!isObjectRecord(value)) {
    return null;
  }

  const normalized: Record<string, unknown> = {};

  for (const [key, entry] of Object.entries(value)) {
    normalized[key] = ensureSerializableMetadata(entry);
  }

  return normalized;
};

const parseThemeId = (value: unknown): string | null => {
  if (value === null || value === undefined) {
    return null;
  }

  const parsed = readString(value);

  if (!parsed || !/^[1-9]\d*$/.test(parsed)) {
    return null;
  }

  return parsed;
};

interface PersistedServiceSource {
  serviceId?: string;
  name: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PersistedServiceItem {
  order: number;
  pluginType: string;
  contentId: string;
  themeId: string | null;
  title?: string;
  metadata?: unknown;
}

interface PersistedServiceDocument {
  version: 1;
  savedAt: string;
  source: PersistedServiceSource;
  items: PersistedServiceItem[];
}

export interface SavedServiceFileSummary {
  fileName: string;
  serviceName: string;
  savedAt: string;
  itemCount: number;
}

export interface ServiceLoadPreviewItem {
  order: number;
  pluginType: string;
  contentId: string;
  themeId: string | null;
  title: string;
  metadata: unknown;
  warnings: string[];
  hasWarning: boolean;
}

interface ResolvedLoadPreviewItem extends ServiceLoadPreviewItem {
  resolvedThemeId: string | null;
}

export interface ServiceLoadPreview {
  fileName: string;
  serviceName: string;
  savedAt: string;
  itemCount: number;
  warningCount: number;
  items: ServiceLoadPreviewItem[];
}

export interface ServiceSaveResult {
  fileName: string;
  savedAt: string;
  serviceName: string;
  itemCount: number;
  warningCount: number;
  preview: ServiceLoadPreview;
}

export interface ServiceLoadResult {
  fileName: string;
  preview: ServiceLoadPreview;
  service: ServiceWithItems | null;
}

export class ServicePersistenceValidationError extends Error {}

interface PluginResolverRegistry {
  getSlideResolver(typeId: string): ReturnType<PluginManager["getSlideResolver"]>;
  resolveSlides(request: Parameters<PluginManager["resolveSlides"]>[0]): ReturnType<PluginManager["resolveSlides"]>;
}

export interface ServicePersistenceManagerOptions {
  serviceStore: ServiceStore;
  customSlidesStore?: Pick<CustomSlidesStore, "getSlideSetById"> | undefined;
  songsStore?: Pick<SongsStore, "getSongById"> | undefined;
  pluginManager?: PluginResolverRegistry | undefined;
  themeStore?: Pick<ThemeStore, "getThemeById"> | undefined;
  servicesDirectory: string;
}

interface PluginContentSnapshot {
  exists: boolean;
  title: string | null;
  metadata: unknown;
  canResolve: boolean;
}

export class ServicePersistenceManager {
  private readonly serviceStore: ServiceStore;
  private readonly customSlidesStore: Pick<CustomSlidesStore, "getSlideSetById"> | undefined;
  private readonly songsStore: Pick<SongsStore, "getSongById"> | undefined;
  private readonly pluginManager: PluginResolverRegistry | undefined;
  private readonly themeStore: Pick<ThemeStore, "getThemeById"> | undefined;
  private readonly servicesDirectory: string;

  public constructor(options: ServicePersistenceManagerOptions) {
    this.serviceStore = options.serviceStore;
    this.customSlidesStore = options.customSlidesStore;
    this.songsStore = options.songsStore;
    this.pluginManager = options.pluginManager;
    this.themeStore = options.themeStore;
    this.servicesDirectory = resolve(options.servicesDirectory);
  }

  public async listSavedServices(): Promise<SavedServiceFileSummary[]> {
    await this.ensureServicesDirectory();

    const entries = await readdir(this.servicesDirectory, { withFileTypes: true });
    const fileNames = entries
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".json"))
      .map((entry) => entry.name);

    const summaries = await Promise.all(
      fileNames.map(async (fileName): Promise<SavedServiceFileSummary | null> => {
        const filePath = this.getValidatedFilePath(fileName);

        try {
          const [raw, metadata] = await Promise.all([readFile(filePath, "utf8"), stat(filePath)]);
          const parsed = this.parsePersistedDocument(raw);

          if (!parsed) {
            return null;
          }

          return {
            fileName,
            serviceName: parsed.source.name,
            savedAt: parsed.savedAt,
            itemCount: parsed.items.length,
            // Keep mtime for stable sort fallback.
            _mtimeMs: metadata.mtimeMs
          } as SavedServiceFileSummary & { _mtimeMs: number };
        } catch {
          return null;
        }
      })
    );

    return summaries
      .filter((summary): summary is SavedServiceFileSummary & { _mtimeMs: number } => summary !== null)
      .sort((left, right) => {
        const parsedSavedAtDelta = Date.parse(right.savedAt) - Date.parse(left.savedAt);

        if (Number.isFinite(parsedSavedAtDelta) && parsedSavedAtDelta !== 0) {
          return parsedSavedAtDelta;
        }

        const mtimeDelta = right._mtimeMs - left._mtimeMs;

        if (mtimeDelta !== 0) {
          return mtimeDelta;
        }

        return right.fileName.localeCompare(left.fileName);
      })
      .map((summary) => ({
        fileName: summary.fileName,
        serviceName: summary.serviceName,
        savedAt: summary.savedAt,
        itemCount: summary.itemCount
      }));
  }

  public async saveService(serviceId: string, requestedFileName?: string): Promise<ServiceSaveResult | null> {
    const service = await this.serviceStore.getServiceById(serviceId);

    if (!service) {
      return null;
    }

    await this.ensureServicesDirectory();

    const sortedItems = service.items.slice().sort((left, right) => left.order - right.order || Number(left.id) - Number(right.id));
    const resolvedItems = await Promise.all(sortedItems.map((item) => this.resolveItemForSave(item)));

    const savedAt = new Date().toISOString();
    const fileName = this.resolveFileName(service.name, requestedFileName);
    const filePath = this.getValidatedFilePath(fileName);

    const persisted: PersistedServiceDocument = {
      version: 1,
      savedAt,
      source: {
        serviceId: service.id,
        name: service.name,
        createdAt: service.createdAt,
        updatedAt: service.updatedAt
      },
      items: resolvedItems.map((item) => ({
        order: item.order,
        pluginType: item.pluginType,
        contentId: item.contentId,
        themeId: item.themeId,
        title: item.title,
        metadata: ensureSerializableMetadata(item.metadata)
      }))
    };

    await writeFile(filePath, `${JSON.stringify(persisted, null, 2)}\n`, "utf8");

    const preview: ServiceLoadPreview = {
      fileName,
      serviceName: service.name,
      savedAt,
      itemCount: resolvedItems.length,
      warningCount: resolvedItems.filter((item) => item.hasWarning).length,
      items: resolvedItems.map((item) => ({
        order: item.order,
        pluginType: item.pluginType,
        contentId: item.contentId,
        themeId: item.themeId,
        title: item.title,
        metadata: item.metadata,
        warnings: [...item.warnings],
        hasWarning: item.hasWarning
      }))
    };

    return {
      fileName,
      savedAt,
      serviceName: service.name,
      itemCount: resolvedItems.length,
      warningCount: preview.warningCount,
      preview
    };
  }

  public async loadService(fileName: string, options: { dryRun?: boolean } = {}): Promise<ServiceLoadResult> {
    await this.ensureServicesDirectory();

    const parsedDocument = await this.readPersistedDocument(fileName);

    if (!parsedDocument) {
      throw new ServicePersistenceValidationError("Saved service file is malformed.");
    }

    const resolvedItems = await Promise.all(parsedDocument.items.map((item) => this.resolvePersistedItem(item)));
    const warningCount = resolvedItems.filter((item) => item.hasWarning).length;

    const preview: ServiceLoadPreview = {
      fileName,
      serviceName: parsedDocument.source.name,
      savedAt: parsedDocument.savedAt,
      itemCount: resolvedItems.length,
      warningCount,
      items: resolvedItems.map((item) => ({
        order: item.order,
        pluginType: item.pluginType,
        contentId: item.contentId,
        themeId: item.themeId,
        title: item.title,
        metadata: item.metadata,
        warnings: [...item.warnings],
        hasWarning: item.hasWarning
      }))
    };

    if (options.dryRun) {
      return {
        fileName,
        preview,
        service: null
      };
    }

    const created = await this.serviceStore.createService({
      name: parsedDocument.source.name
    });

    for (const item of resolvedItems
      .slice()
      .sort((left, right) => left.order - right.order || left.contentId.localeCompare(right.contentId))) {
      await this.serviceStore.addServiceItem(created.id, {
        pluginType: item.pluginType,
        contentId: item.contentId,
        themeId: item.resolvedThemeId
      });
    }

    const loaded = await this.serviceStore.getServiceById(created.id);

    if (!loaded) {
      throw new Error("Failed to load the created service.");
    }

    return {
      fileName,
      preview,
      service: loaded
    };
  }

  private async ensureServicesDirectory(): Promise<void> {
    await mkdir(this.servicesDirectory, { recursive: true });
  }

  private resolveFileName(serviceName: string, requestedFileName?: string): string {
    if (!requestedFileName || requestedFileName.trim().length === 0) {
      return `${slugify(serviceName)}-${toTimestamp(new Date())}.json`;
    }

    const trimmed = requestedFileName.trim();
    const normalized = trimmed.toLowerCase().endsWith(".json") ? trimmed : `${trimmed}.json`;

    if (!/^[a-zA-Z0-9._-]+\.json$/.test(normalized)) {
      throw new ServicePersistenceValidationError("Invalid file name.");
    }

    if (normalized.includes("..") || normalized.includes("/") || normalized.includes("\\")) {
      throw new ServicePersistenceValidationError("Invalid file name.");
    }

    return normalized;
  }

  private getValidatedFilePath(fileName: string): string {
    const normalizedName = basename(fileName);

    if (normalizedName !== fileName) {
      throw new ServicePersistenceValidationError("Invalid file name.");
    }

    if (!/^[a-zA-Z0-9._-]+\.json$/.test(normalizedName)) {
      throw new ServicePersistenceValidationError("Invalid file name.");
    }

    const fullPath = resolve(join(this.servicesDirectory, normalizedName));

    if (!fullPath.startsWith(this.servicesDirectory)) {
      throw new ServicePersistenceValidationError("Invalid file path.");
    }

    return fullPath;
  }

  private async readPersistedDocument(fileName: string): Promise<PersistedServiceDocument | null> {
    const filePath = this.getValidatedFilePath(fileName);

    try {
      const raw = await readFile(filePath, "utf8");
      return this.parsePersistedDocument(raw);
    } catch {
      return null;
    }
  }

  private parsePersistedDocument(raw: string): PersistedServiceDocument | null {
    let parsed: unknown;

    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }

    if (!isObjectRecord(parsed) || parsed.version !== 1) {
      return null;
    }

    if (!isObjectRecord(parsed.source)) {
      return null;
    }

    const serviceName = readString(parsed.source.name);

    if (!serviceName) {
      return null;
    }

    const savedAtRaw = readString(parsed.savedAt);
    const savedAt = savedAtRaw ?? new Date(0).toISOString();

    if (!Array.isArray(parsed.items)) {
      return null;
    }

    const items = parsed.items
      .map((item, index) => this.parsePersistedItem(item, index))
      .filter((item): item is PersistedServiceItem => item !== null)
      .sort((left, right) => left.order - right.order || left.contentId.localeCompare(right.contentId));

    if (items.length !== parsed.items.length) {
      return null;
    }

    return {
      version: 1,
      savedAt,
      source: {
        name: serviceName,
        ...(readString(parsed.source.serviceId) ? { serviceId: readString(parsed.source.serviceId)! } : {}),
        ...(readString(parsed.source.createdAt) ? { createdAt: readString(parsed.source.createdAt)! } : {}),
        ...(readString(parsed.source.updatedAt) ? { updatedAt: readString(parsed.source.updatedAt)! } : {})
      },
      items
    };
  }

  private parsePersistedItem(value: unknown, fallbackOrder: number): PersistedServiceItem | null {
    if (!isObjectRecord(value)) {
      return null;
    }

    const pluginType = readString(value.pluginType);
    const contentId = readString(value.contentId);

    if (!pluginType || !contentId) {
      return null;
    }

    const rawOrder = value.order;
    const order = typeof rawOrder === "number" && Number.isInteger(rawOrder) && rawOrder >= 0 ? rawOrder : fallbackOrder;

    const themeId = parseThemeId(value.themeId);
    const title = readString(value.title) ?? undefined;

    return {
      order,
      pluginType,
      contentId,
      themeId,
      ...(title ? { title } : {}),
      ...(Object.hasOwn(value, "metadata") ? { metadata: ensureSerializableMetadata(value.metadata) } : {})
    };
  }

  private async resolveItemForSave(item: ServiceItemRecord): Promise<ServiceLoadPreviewItem> {
    const snapshot = await this.resolveContentSnapshot(item.pluginType, item.contentId);
    const warnings: string[] = [];

    if (snapshot.canResolve && !snapshot.exists) {
      warnings.push("missing-content");
    }

    const { resolvedThemeId, missingTheme } = await this.resolveThemeId(item.themeId);

    if (missingTheme) {
      warnings.push("missing-theme");
    }

    const title = snapshot.title ?? buildFallbackTitle(item.pluginType, item.contentId);

    return {
      order: item.order,
      pluginType: item.pluginType,
      contentId: item.contentId,
      themeId: resolvedThemeId,
      title,
      metadata: ensureSerializableMetadata(snapshot.metadata),
      warnings,
      hasWarning: warnings.length > 0
    };
  }

  private async resolvePersistedItem(item: PersistedServiceItem): Promise<ResolvedLoadPreviewItem> {
    const snapshot = await this.resolveContentSnapshot(item.pluginType, item.contentId);
    const warnings: string[] = [];

    if (snapshot.canResolve && !snapshot.exists) {
      warnings.push("missing-content");
    }

    const { resolvedThemeId, missingTheme } = await this.resolveThemeId(item.themeId);

    if (missingTheme) {
      warnings.push("missing-theme");
    }

    const metadata = snapshot.exists ? snapshot.metadata : ensureSerializableMetadata(item.metadata);
    const title =
      snapshot.title ?? item.title ?? inferTitleFromMetadata(item.metadata) ?? buildFallbackTitle(item.pluginType, item.contentId);

    return {
      order: item.order,
      pluginType: item.pluginType,
      contentId: item.contentId,
      themeId: resolvedThemeId,
      resolvedThemeId,
      title,
      metadata,
      warnings,
      hasWarning: warnings.length > 0
    };
  }

  private async resolveThemeId(themeId: string | null): Promise<{ resolvedThemeId: string | null; missingTheme: boolean }> {
    if (!themeId) {
      return {
        resolvedThemeId: null,
        missingTheme: false
      };
    }

    if (!this.themeStore) {
      return {
        resolvedThemeId: themeId,
        missingTheme: false
      };
    }

    const existingTheme = await this.themeStore.getThemeById(themeId);

    if (!existingTheme) {
      return {
        resolvedThemeId: null,
        missingTheme: true
      };
    }

    return {
      resolvedThemeId: existingTheme.id,
      missingTheme: false
    };
  }

  private async resolveContentSnapshot(pluginType: string, contentId: string): Promise<PluginContentSnapshot> {
    const hasResolver = this.pluginManager?.getSlideResolver(pluginType) !== undefined;

    if (pluginType === "custom-slides" && this.customSlidesStore) {
      const parsedId = parseCustomSlidesId(contentId);

      if (!parsedId) {
        return {
          exists: false,
          title: null,
          metadata: null,
          canResolve: true
        };
      }

      const slideSet = await this.customSlidesStore.getSlideSetById(parsedId);

      if (!slideSet) {
        return {
          exists: false,
          title: null,
          metadata: null,
          canResolve: true
        };
      }

      return {
        exists: true,
        title: slideSet.title,
        metadata: {
          title: slideSet.title,
          slideCount: slideSet.slides.length,
          slides: slideSet.slides
            .slice()
            .sort((left, right) => left.order - right.order)
            .map((slide) => ({
              id: slide.id,
              text: slide.text,
              order: slide.order
            }))
        },
        canResolve: true
      };
    }

    if (pluginType === "songs" && this.songsStore) {
      const parsedId = parseSongId(contentId);

      if (!parsedId) {
        return {
          exists: false,
          title: null,
          metadata: null,
          canResolve: true
        };
      }

      const song = await this.songsStore.getSongById(parsedId);

      if (!song) {
        return {
          exists: false,
          title: null,
          metadata: null,
          canResolve: true
        };
      }

      return {
        exists: true,
        title: song.title,
        metadata: {
          title: song.title,
          author: song.author,
          key: song.key,
          copyright: song.copyright,
          sectionCount: song.sections.length,
          sections: song.sections
            .slice()
            .sort((left, right) => left.order - right.order)
            .map((section) => ({
              id: section.id,
              label: section.label,
              type: section.type,
              lyrics: section.lyrics,
              order: section.order
            }))
        },
        canResolve: true
      };
    }

    let resolvedSlides: ResolvedSlide[] | null = null;

    if (hasResolver && this.pluginManager) {
      try {
        resolvedSlides = await this.pluginManager.resolveSlides({
          serviceId: "persistence-snapshot",
          serviceItemId: "0",
          pluginType,
          contentId,
          themeId: null
        });
      } catch {
        resolvedSlides = null;
      }

      if (!Array.isArray(resolvedSlides) || resolvedSlides.length === 0) {
        return {
          exists: false,
          title: null,
          metadata: null,
          canResolve: true
        };
      }

      const metadata = this.toResolverMetadata(pluginType, contentId, resolvedSlides);
      const resolvedTitle = inferTitleFromMetadata(metadata) ?? this.inferTitleFromResolvedSlides(resolvedSlides);

      return {
        exists: true,
        title: resolvedTitle,
        metadata,
        canResolve: true
      };
    }

    return {
      exists: true,
      title: buildFallbackTitle(pluginType, contentId),
      metadata: null,
      canResolve: false
    };
  }

  private inferTitleFromResolvedSlides(resolvedSlides: ResolvedSlide[]): string | null {
    for (const slide of resolvedSlides) {
      const title = readString(slide.title);

      if (title) {
        return title;
      }

      const contentTitle = isObjectRecord(slide.content) ? readString(slide.content.title) : null;

      if (contentTitle) {
        return contentTitle;
      }
    }

    return null;
  }

  private toResolverMetadata(pluginType: string, contentId: string, resolvedSlides: ResolvedSlide[]): unknown {
    return {
      pluginType,
      contentId,
      slideCount: resolvedSlides.length,
      slides: resolvedSlides.map((slide, index) => ({
        id: readString(slide.id) ?? `${pluginType}:${contentId}:${index}`,
        title: readString(slide.title),
        text: readString(slide.text),
        content: ensureSerializableMetadata(slide.content)
      }))
    };
  }

  public static mergePreviewTitles(
    existingTitles: Record<string, string>,
    preview: ServiceLoadPreview
  ): Record<string, string> {
    const nextTitles = { ...existingTitles };

    for (const item of preview.items) {
      const key = toContentKey(item.pluginType, item.contentId);
      nextTitles[key] = item.title;
    }

    return nextTitles;
  }
}
