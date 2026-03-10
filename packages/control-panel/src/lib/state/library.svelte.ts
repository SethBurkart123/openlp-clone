import type {
  LibraryItemSummary,
  LoadCustomSlidesLibraryOptions,
  LoadCustomSlidesLibraryResult,
  LoadImagesLibraryOptions,
  LoadImagesLibraryResult,
  LoadMediaLibraryOptions,
  LoadMediaLibraryResult,
  LoadSongsLibraryOptions,
  LoadSongsLibraryResult,
  ImageApiRecord,
  ImageGroupApiRecord,
  ImageGroupSummary,
  MediaApiRecord,
  PersistedServicePreview,
  PluginSummary,
  SongApiSummary
} from "$lib/types";
import {
  customSlidesEndpoint,
  customSlidesPluginId,
  fallbackImagesPlugin,
  fallbackMediaPlugin,
  fallbackPlugin,
  fallbackSongsPlugin,
  imagesEndpoint,
  imagesPluginId,
  mediaEndpoint,
  mediaPluginId,
  pluginEndpoint,
  songsEndpoint,
  songsPluginId
} from "$lib/utils/constants";
import { parseErrorMessage, readJsonSafely } from "$lib/utils/http";
import { buildLibraryItemsForPlugin, mapCustomSlidesLibraryItems, toImageGroupLibraryItem, toImageGroupSummary, toImageLibraryItem, toMediaLibraryItem, toSongLibraryItem } from "$lib/utils/library";

type FetchLike = typeof fetch;

type PromptLike = (message?: string, defaultValue?: string) => string | null;

export interface LibraryStateOptions {
  fetchFn?: FetchLike;
  setMessage?: (message: string | null) => void;
  pickImageFile?: () => Promise<File | null>;
  pickMediaFile?: () => Promise<File | null>;
  promptFn?: PromptLike;
  readFileAsDataUrl?: (file: File) => Promise<string>;
  generateId?: () => string;
  now?: () => Date;
}

export interface RegisterContentTitleInput {
  pluginType: string;
  contentId: string;
  title: string;
}

export interface LibraryState {
  plugins: PluginSummary[];
  selectedPluginId: string | null;
  libraryItemsByPlugin: Record<string, LibraryItemSummary[]>;
  imageGroupOptions: ImageGroupSummary[];
  songsSearchQuery: string;
  addingContentId: string | null;
  deletingCustomSlidesId: string | null;
  deletingSongId: string | null;
  deletingImageId: string | null;
  deletingMediaId: string | null;
  deletingContentId: string | null;
  assigningImageId: string | null;
  creatingImageGroup: boolean;
  contentTitleById: Record<string, string>;
  setAddingContentId: (value: string | null) => void;
  selectPlugin: (pluginId: string) => void;
  handleSongSearchQueryChange: (query: string) => void;
  registerContentTitle: (input: RegisterContentTitleInput) => void;
  registerPreviewTitles: (preview: PersistedServicePreview) => void;
  loadPlugins: () => Promise<void>;
  loadCustomSlidesLibrary: (options?: LoadCustomSlidesLibraryOptions) => Promise<LoadCustomSlidesLibraryResult>;
  loadSongsLibrary: (options?: LoadSongsLibraryOptions) => Promise<LoadSongsLibraryResult>;
  loadImagesLibrary: (options?: LoadImagesLibraryOptions) => Promise<LoadImagesLibraryResult>;
  loadMediaLibrary: (options?: LoadMediaLibraryOptions) => Promise<LoadMediaLibraryResult>;
  uploadImage: () => Promise<void>;
  uploadMedia: () => Promise<void>;
  createImageGroup: () => Promise<void>;
  assignImageGroup: (imageId: string, groupId: string | null) => Promise<void>;
  deleteCustomSlidesSet: (item: LibraryItemSummary) => Promise<void>;
  deleteSong: (item: LibraryItemSummary) => Promise<void>;
  deleteImage: (item: LibraryItemSummary) => Promise<void>;
  deleteMedia: (item: LibraryItemSummary) => Promise<void>;
}

const selectSingleFile = async (accept: string): Promise<File | null> => {
  if (typeof document === "undefined") {
    return null;
  }

  const input = document.createElement("input");
  input.type = "file";
  input.accept = accept;
  input.multiple = false;

  await new Promise<void>((resolve) => {
    input.addEventListener(
      "change",
      () => {
        resolve();
      },
      { once: true }
    );

    input.click();
  });

  return input.files?.[0] ?? null;
};

const defaultReadFileAsDataUrl = async (file: File): Promise<string> => {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.addEventListener("load", () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }

      reject(new Error("Failed to read image file."));
    });

    reader.addEventListener("error", () => {
      reject(new Error("Failed to read image file."));
    });

    reader.readAsDataURL(file);
  });
};

const defaultPromptFn: PromptLike = (message = "", defaultValue = "") => {
  if (typeof window === "undefined") {
    return null;
  }

  return window.prompt(message, defaultValue);
};

function defaultSetMessage() {
  return undefined;
}

function defaultPickImageFile() {
  return selectSingleFile("image/*");
}

function defaultPickMediaFile() {
  return selectSingleFile("video/*,audio/*");
}

function defaultGenerateId() {
  return crypto.randomUUID();
}

function defaultNow(): Date {
  return new Date();
}

const resolveContentKey = (pluginType: string, contentId: string): string => {
  if (pluginType === customSlidesPluginId) {
    return `${customSlidesPluginId}:${contentId}`;
  }

  if (pluginType === songsPluginId) {
    return `${songsPluginId}:${contentId}`;
  }

  if (pluginType === imagesPluginId) {
    return `${imagesPluginId}:${contentId}`;
  }

  if (pluginType === mediaPluginId) {
    return `${mediaPluginId}:${contentId}`;
  }

  return contentId;
};

export const createLibraryState = (options: LibraryStateOptions = {}): LibraryState => {
  const fetchFn = options.fetchFn ?? fetch;
  const setMessage = options.setMessage ?? defaultSetMessage;
  const pickImageFile = options.pickImageFile ?? defaultPickImageFile;
  const pickMediaFile = options.pickMediaFile ?? defaultPickMediaFile;
  const promptFn = options.promptFn ?? defaultPromptFn;
  const readFileAsDataUrl = options.readFileAsDataUrl ?? defaultReadFileAsDataUrl;
  const generateId = options.generateId ?? defaultGenerateId;
  const now = options.now ?? defaultNow;

  let plugins = $state<PluginSummary[]>([]);
  let selectedPluginId = $state<string | null>(null);
  let libraryItemsByPlugin = $state<Record<string, LibraryItemSummary[]>>({});
  let imageGroupOptions = $state<ImageGroupSummary[]>([]);
  let songsSearchQuery = $state("");
  let addingContentId = $state<string | null>(null);
  let deletingCustomSlidesId = $state<string | null>(null);
  let deletingSongId = $state<string | null>(null);
  let deletingImageId = $state<string | null>(null);
  let deletingMediaId = $state<string | null>(null);
  let assigningImageId = $state<string | null>(null);
  let creatingImageGroup = $state(false);
  let contentTitleById = $state<Record<string, string>>({});

  let songsSearchRequestSequence = 0;
  let imageLibraryRequestSequence = 0;

  const updateContentTitlesForPlugin = (pluginId: string, items: LibraryItemSummary[]) => {
    const nextTitles = { ...contentTitleById };

    Object.keys(nextTitles).forEach((key) => {
      if (key.startsWith(`${pluginId}:`)) {
        delete nextTitles[key];
      }
    });

    items.forEach((item) => {
      nextTitles[resolveContentKey(item.pluginType, item.id)] = item.title;
    });

    contentTitleById = nextTitles;
  };

  const applyImagesLibraryItems = (items: LibraryItemSummary[], groups: ImageGroupSummary[]) => {
    libraryItemsByPlugin = {
      ...libraryItemsByPlugin,
      [imagesPluginId]: items
    };

    imageGroupOptions = groups;
    updateContentTitlesForPlugin(imagesPluginId, items);
  };

  const applySongsLibraryItems = (items: LibraryItemSummary[]) => {
    libraryItemsByPlugin = {
      ...libraryItemsByPlugin,
      [songsPluginId]: items
    };

    updateContentTitlesForPlugin(songsPluginId, items);
  };

  const applyMediaLibraryItems = (items: LibraryItemSummary[]) => {
    libraryItemsByPlugin = {
      ...libraryItemsByPlugin,
      [mediaPluginId]: items
    };

    updateContentTitlesForPlugin(mediaPluginId, items);
  };

  const applyCustomSlidesLibraryItems = (items: LibraryItemSummary[]) => {
    libraryItemsByPlugin = {
      ...libraryItemsByPlugin,
      [customSlidesPluginId]: items
    };

    updateContentTitlesForPlugin(customSlidesPluginId, items);
  };

  const removeImageLibraryItem = (imageId: string): LibraryItemSummary[] => {
    const existing = libraryItemsByPlugin[imagesPluginId] ?? [];
    const next = existing.filter((item) => item.id !== imageId);
    applyImagesLibraryItems(next, imageGroupOptions);
    return existing;
  };

  const removeSongLibraryItem = (songId: string): LibraryItemSummary[] => {
    const existing = libraryItemsByPlugin[songsPluginId] ?? [];
    const next = existing.filter((item) => item.id !== songId);
    applySongsLibraryItems(next);
    return existing;
  };

  const removeMediaLibraryItem = (mediaId: string): LibraryItemSummary[] => {
    const existing = libraryItemsByPlugin[mediaPluginId] ?? [];
    const next = existing.filter((item) => item.id !== mediaId);
    applyMediaLibraryItems(next);
    return existing;
  };

  const removeCustomSlidesLibraryItem = (slideSetId: string): LibraryItemSummary[] => {
    const existing = libraryItemsByPlugin[customSlidesPluginId] ?? [];
    const next = existing.filter((item) => item.id !== slideSetId);
    applyCustomSlidesLibraryItems(next);
    return existing;
  };

  const refreshLibraryItems = (nextPlugins: PluginSummary[]) => {
    const nextItems: Record<string, LibraryItemSummary[]> = {};

    nextPlugins.forEach((plugin) => {
      if (plugin.id === customSlidesPluginId || plugin.id === songsPluginId || plugin.id === imagesPluginId || plugin.id === mediaPluginId) {
        nextItems[plugin.id] = libraryItemsByPlugin[plugin.id] ?? [];
        return;
      }

      nextItems[plugin.id] = libraryItemsByPlugin[plugin.id] ?? buildLibraryItemsForPlugin(plugin);
    });

    libraryItemsByPlugin = nextItems;

    const nextTitles = { ...contentTitleById };

    Object.values(nextItems)
      .flat()
      .forEach((item) => {
        nextTitles[resolveContentKey(item.pluginType, item.id)] = item.title;
      });

    contentTitleById = nextTitles;
  };

  const loadMediaLibrary = async (libraryOptions: LoadMediaLibraryOptions = {}): Promise<LoadMediaLibraryResult> => {
    const { surfaceErrors = false, preserveExisting = false, failureMessagePrefix } = libraryOptions;

    try {
      const response = await fetchFn(mediaEndpoint, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load media (${response.status})`);
      }

      const payload = (await response.json()) as {
        media?: MediaApiRecord[];
      };

      const mapped = (payload.media ?? []).map((media) => toMediaLibraryItem(media));
      applyMediaLibraryItems(mapped);

      return {
        ok: true,
        items: mapped
      };
    } catch (error) {
      if (!preserveExisting) {
        applyMediaLibraryItems([]);
      }

      if (surfaceErrors) {
        const message = error instanceof Error ? error.message : "Unknown error";
        setMessage(`${failureMessagePrefix ?? "Could not refresh media library"}: ${message}.`);
      }

      return {
        ok: false,
        items: libraryItemsByPlugin[mediaPluginId] ?? []
      };
    }
  };

  const loadSongsLibrary = async (libraryOptions: LoadSongsLibraryOptions = {}): Promise<LoadSongsLibraryResult> => {
    const { query = songsSearchQuery, surfaceErrors = false, preserveExisting = false, failureMessagePrefix } = libraryOptions;
    const search = query.trim();
    const endpoint = search.length > 0 ? `${songsEndpoint}/search?q=${encodeURIComponent(search)}` : songsEndpoint;
    const requestSequence = ++songsSearchRequestSequence;

    songsSearchQuery = query;

    try {
      const response = await fetchFn(endpoint, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load songs (${response.status})`);
      }

      const payload = (await response.json()) as {
        songs?: SongApiSummary[];
      };

      const mapped = (payload.songs ?? []).map((song) => toSongLibraryItem(song));

      if (requestSequence === songsSearchRequestSequence) {
        applySongsLibraryItems(mapped);
      }

      return {
        ok: true,
        items: mapped
      };
    } catch (error) {
      if (requestSequence === songsSearchRequestSequence && !preserveExisting) {
        applySongsLibraryItems([]);
      }

      if (requestSequence === songsSearchRequestSequence && surfaceErrors) {
        const message = error instanceof Error ? error.message : "Unknown error";
        setMessage(`${failureMessagePrefix ?? "Could not refresh songs library"}: ${message}.`);
      }

      return {
        ok: false,
        items: libraryItemsByPlugin[songsPluginId] ?? []
      };
    }
  };

  const loadImagesLibrary = async (libraryOptions: LoadImagesLibraryOptions = {}): Promise<LoadImagesLibraryResult> => {
    const { surfaceErrors = false, preserveExisting = false, failureMessagePrefix } = libraryOptions;
    const requestSequence = ++imageLibraryRequestSequence;

    try {
      const response = await fetchFn(imagesEndpoint, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load images (${response.status})`);
      }

      const payload = (await response.json()) as {
        images?: ImageApiRecord[];
        groups?: ImageGroupApiRecord[];
      };

      const images = (payload.images ?? []).map((image) => toImageLibraryItem(image));
      const imageCountByGroupId = new Map<string, number>();

      images.forEach((image) => {
        if (image.groupId) {
          imageCountByGroupId.set(image.groupId, (imageCountByGroupId.get(image.groupId) ?? 0) + 1);
        }
      });

      const groups = (payload.groups ?? []).map((group) => toImageGroupSummary(group, imageCountByGroupId));
      const groupItems = groups.map((group) => toImageGroupLibraryItem(group));
      const nextItems = [...groupItems, ...images];

      if (requestSequence === imageLibraryRequestSequence) {
        applyImagesLibraryItems(nextItems, groups);
      }

      return {
        ok: true,
        items: nextItems,
        groups
      };
    } catch (error) {
      if (requestSequence === imageLibraryRequestSequence && !preserveExisting) {
        applyImagesLibraryItems([], []);
      }

      if (requestSequence === imageLibraryRequestSequence && surfaceErrors) {
        const message = error instanceof Error ? error.message : "Unknown error";
        setMessage(`${failureMessagePrefix ?? "Could not refresh images library"}: ${message}.`);
      }

      return {
        ok: false,
        items: libraryItemsByPlugin[imagesPluginId] ?? [],
        groups: imageGroupOptions
      };
    }
  };

  const loadCustomSlidesLibrary = async (
    libraryOptions: LoadCustomSlidesLibraryOptions = {}
  ): Promise<LoadCustomSlidesLibraryResult> => {
    const { surfaceErrors = false, preserveExisting = false, failureMessagePrefix } = libraryOptions;

    try {
      const response = await fetchFn(customSlidesEndpoint, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load custom slides (${response.status})`);
      }

      const payload = (await response.json()) as {
        slideSets?: Array<{
          id: string;
          title: string;
          slideCount: number;
          createdAt: string;
          updatedAt: string;
        }>;
      };

      const mapped = mapCustomSlidesLibraryItems(payload.slideSets ?? []);
      applyCustomSlidesLibraryItems(mapped);

      return {
        ok: true,
        items: mapped
      };
    } catch (error) {
      if (!preserveExisting) {
        applyCustomSlidesLibraryItems([]);
      }

      if (surfaceErrors) {
        const message = error instanceof Error ? error.message : "Unknown error";
        setMessage(`${failureMessagePrefix ?? "Could not refresh custom slides library"}: ${message}.`);
      }

      return {
        ok: false,
        items: libraryItemsByPlugin[customSlidesPluginId] ?? []
      };
    }
  };

  const registerContentTitle = ({ pluginType, contentId, title }: RegisterContentTitleInput) => {
    contentTitleById = {
      ...contentTitleById,
      [resolveContentKey(pluginType, contentId)]: title
    };
  };

  const setAddingContentId = (value: string | null) => {
    addingContentId = value;
  };

  const registerPreviewTitles = (preview: PersistedServicePreview) => {
    const nextTitles = { ...contentTitleById };

    preview.items.forEach((item) => {
      nextTitles[resolveContentKey(item.pluginType, item.contentId)] = item.title;
    });

    contentTitleById = nextTitles;
  };

  const selectPlugin = (pluginId: string) => {
    selectedPluginId = pluginId;
  };

  const handleSongSearchQueryChange = (query: string) => {
    void loadSongsLibrary({ query });
  };

  const uploadImage = async () => {
    const selected = await pickImageFile();

    if (!selected) {
      return;
    }

    addingContentId = "images:upload";
    setMessage(null);

    const optimisticId = `temp-image:${generateId()}`;
    const optimisticUrl = await readFileAsDataUrl(selected).catch(() => "");
    const optimisticTimestamp = now().toISOString();
    const optimisticItem: LibraryItemSummary = {
      id: optimisticId,
      title: selected.name,
      pluginType: imagesPluginId,
      slideCount: 1,
      thumbnailUrl: optimisticUrl,
      groupId: null,
      groupName: null,
      createdAt: optimisticTimestamp,
      updatedAt: optimisticTimestamp,
      kind: "image"
    };

    const existing = libraryItemsByPlugin[imagesPluginId] ?? [];
    applyImagesLibraryItems([optimisticItem, ...existing], imageGroupOptions);

    let uploadedImage: ImageApiRecord | null = null;

    try {
      const formData = new FormData();
      formData.set("file", selected);

      const response = await fetchFn(`${imagesEndpoint}/upload`, {
        method: "POST",
        body: formData
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to upload image (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = (await readJsonSafely(response)) as ImageApiRecord | null;

      if (!payload || typeof payload.id !== "string" || payload.id.trim().length === 0) {
        throw new Error("Image upload succeeded, but response payload was malformed.");
      }

      uploadedImage = {
        id: payload.id.trim(),
        filename: typeof payload.filename === "string" && payload.filename.trim().length > 0 ? payload.filename : selected.name,
        path: typeof payload.path === "string" ? payload.path : optimisticUrl,
        groupId: payload.groupId ?? null,
        groupName: payload.groupName ?? null,
        createdAt: typeof payload.createdAt === "string" && payload.createdAt.trim().length > 0 ? payload.createdAt : optimisticTimestamp
      };

      const currentItems = libraryItemsByPlugin[imagesPluginId] ?? [];
      const reconciledItems = currentItems.map((item) => {
        if (item.id !== optimisticId) {
          return item;
        }

        return toImageLibraryItem(uploadedImage!);
      });

      applyImagesLibraryItems(reconciledItems, imageGroupOptions);

      let refreshResult = await loadImagesLibrary({
        surfaceErrors: false,
        preserveExisting: true
      });

      if (!refreshResult.ok) {
        refreshResult = await loadImagesLibrary({
          surfaceErrors: false,
          preserveExisting: true
        });
      }

      const createdImage = uploadedImage;

      if (!refreshResult.ok) {
        const withoutUploaded = (libraryItemsByPlugin[imagesPluginId] ?? []).filter((item) => item.id !== createdImage.id);
        const nextGroups = imageGroupOptions.map((group) =>
          group.id === createdImage.groupId
            ? {
                ...group,
                imageCount: Math.max(0, group.imageCount - 1)
              }
            : group
        );
        applyImagesLibraryItems(withoutUploaded, nextGroups);
        setMessage(`Uploaded ${selected.name}, but image refresh failed after retry. The temporary entry was removed; please refresh and retry.`);
        return;
      }

      setMessage(`Uploaded ${selected.name}.`);
    } catch (error) {
      const rollbackItems = (libraryItemsByPlugin[imagesPluginId] ?? []).filter(
        (item) => item.id !== optimisticId && (!uploadedImage || item.id !== uploadedImage.id)
      );
      applyImagesLibraryItems(rollbackItems, imageGroupOptions);
      setMessage(error instanceof Error ? error.message : "Could not upload image.");
    } finally {
      addingContentId = null;
    }
  };

  const createImageGroup = async () => {
    if (creatingImageGroup) {
      return;
    }

    const proposed = promptFn("Name for image group", "");
    const name = proposed?.trim() ?? "";

    if (name.length === 0) {
      return;
    }

    creatingImageGroup = true;

    try {
      const response = await fetchFn(`${imagesEndpoint}/groups`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          name
        })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to create group (${response.status})`);
        throw new Error(errorMessage);
      }

      const refreshResult = await loadImagesLibrary({
        surfaceErrors: true,
        preserveExisting: true,
        failureMessagePrefix: `Created ${name}, but image refresh failed`
      });

      if (!refreshResult.ok) {
        return;
      }

      setMessage(`Created image group ${name}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create image group.");
    } finally {
      creatingImageGroup = false;
    }
  };

  const assignImageGroup = async (imageId: string, groupId: string | null) => {
    if (assigningImageId) {
      return;
    }

    assigningImageId = imageId;

    const existingItems = libraryItemsByPlugin[imagesPluginId] ?? [];
    const selectedGroup = groupId ? imageGroupOptions.find((group) => group.id === groupId) : null;
    const optimisticItems = existingItems.map((item) => {
      if (item.id !== imageId) {
        return item;
      }

      return {
        ...item,
        groupId,
        groupName: selectedGroup?.name ?? null
      };
    });

    applyImagesLibraryItems(optimisticItems, imageGroupOptions);

    try {
      const response = await fetchFn(`${imagesEndpoint}/${imageId}/group`, {
        method: "PUT",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          groupId
        })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to assign image group (${response.status})`);
        throw new Error(errorMessage);
      }

      const refreshResult = await loadImagesLibrary({
        surfaceErrors: true,
        preserveExisting: true,
        failureMessagePrefix: "Updated image group assignment, but refresh failed"
      });

      if (!refreshResult.ok) {
        return;
      }

      setMessage("Updated image group assignment.");
    } catch (error) {
      applyImagesLibraryItems(existingItems, imageGroupOptions);
      setMessage(error instanceof Error ? error.message : "Could not update image group assignment.");
    } finally {
      assigningImageId = null;
    }
  };

  const deleteCustomSlidesSet = async (item: LibraryItemSummary) => {
    deletingCustomSlidesId = item.id;
    const previousItems = removeCustomSlidesLibraryItem(item.id);

    try {
      const response = await fetchFn(`${customSlidesEndpoint}/${item.id}`, {
        method: "DELETE",
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to delete custom slides (${response.status})`);
      }

      const refreshResult = await loadCustomSlidesLibrary({
        surfaceErrors: true,
        preserveExisting: true,
        failureMessagePrefix: `Deleted ${item.title}, but the library refresh failed`
      });

      if (!refreshResult.ok) {
        return;
      }

      if (refreshResult.items.some((libraryItem) => libraryItem.id === item.id)) {
        applyCustomSlidesLibraryItems(previousItems);
        setMessage(`Delete completed, but ${item.title} is still visible. Please retry or reload.`);
        return;
      }

      setMessage(`Deleted ${item.title}.`);
    } catch {
      applyCustomSlidesLibraryItems(previousItems);
      setMessage("Could not delete this custom slide set.");
    } finally {
      deletingCustomSlidesId = null;
    }
  };

  const deleteSong = async (item: LibraryItemSummary) => {
    deletingSongId = item.id;
    const previousItems = removeSongLibraryItem(item.id);

    try {
      const response = await fetchFn(`${songsEndpoint}/${item.id}`, {
        method: "DELETE",
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to delete song (${response.status})`);
      }

      const refreshResult = await loadSongsLibrary({
        query: songsSearchQuery,
        surfaceErrors: true,
        preserveExisting: true,
        failureMessagePrefix: `Deleted ${item.title}, but songs refresh failed`
      });

      if (!refreshResult.ok) {
        return;
      }

      if (refreshResult.items.some((libraryItem) => libraryItem.id === item.id)) {
        applySongsLibraryItems(previousItems);
        setMessage(`Delete completed, but ${item.title} is still visible. Please retry or reload.`);
        return;
      }

      setMessage(`Deleted ${item.title}.`);
    } catch {
      applySongsLibraryItems(previousItems);
      setMessage("Could not delete this song.");
    } finally {
      deletingSongId = null;
    }
  };

  const deleteImage = async (item: LibraryItemSummary) => {
    deletingImageId = item.id;
    const previousItems = removeImageLibraryItem(item.id);

    try {
      const response = await fetchFn(`${imagesEndpoint}/${item.id}`, {
        method: "DELETE",
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to delete image (${response.status})`);
        throw new Error(errorMessage);
      }

      const refreshResult = await loadImagesLibrary({
        surfaceErrors: true,
        preserveExisting: true,
        failureMessagePrefix: `Deleted ${item.title}, but image refresh failed`
      });

      if (!refreshResult.ok) {
        return;
      }

      if (refreshResult.items.some((libraryItem) => libraryItem.id === item.id)) {
        applyImagesLibraryItems(previousItems, imageGroupOptions);
        setMessage(`Delete completed, but ${item.title} is still visible. Please retry or reload.`);
        return;
      }

      setMessage(`Deleted ${item.title}.`);
    } catch (error) {
      applyImagesLibraryItems(previousItems, imageGroupOptions);
      setMessage(error instanceof Error ? error.message : "Could not delete this image.");
    } finally {
      deletingImageId = null;
    }
  };

  const deleteMedia = async (item: LibraryItemSummary) => {
    deletingMediaId = item.id;
    const previousItems = removeMediaLibraryItem(item.id);

    try {
      const response = await fetchFn(`${mediaEndpoint}/${item.id}`, {
        method: "DELETE",
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to delete media (${response.status})`);
        throw new Error(errorMessage);
      }

      const refreshResult = await loadMediaLibrary({
        surfaceErrors: true,
        preserveExisting: true,
        failureMessagePrefix: `Deleted ${item.title}, but media refresh failed`
      });

      if (!refreshResult.ok) {
        return;
      }

      if (refreshResult.items.some((libraryItem) => libraryItem.id === item.id)) {
        applyMediaLibraryItems(previousItems);
        setMessage(`Delete completed, but ${item.title} is still visible. Please retry or reload.`);
        return;
      }

      setMessage(`Deleted ${item.title}.`);
    } catch (error) {
      applyMediaLibraryItems(previousItems);
      setMessage(error instanceof Error ? error.message : "Could not delete this media item.");
    } finally {
      deletingMediaId = null;
    }
  };

  const uploadMedia = async () => {
    const selected = await pickMediaFile();

    if (!selected) {
      return;
    }

    addingContentId = "media:upload";
    setMessage(null);

    const optimisticId = `temp-media:${generateId()}`;
    const optimisticTimestamp = now().toISOString();
    const mimeType = selected.type.toLowerCase();
    const mediaType: "video" | "audio" = mimeType.startsWith("video/") ? "video" : "audio";
    const optimisticItem: LibraryItemSummary = {
      id: optimisticId,
      title: selected.name,
      pluginType: mediaPluginId,
      slideCount: 1,
      createdAt: optimisticTimestamp,
      updatedAt: optimisticTimestamp,
      kind: mediaType,
      mediaType,
      mediaTypeLabel: mediaType === "video" ? "Video" : "Audio",
      mimeType: selected.type,
      durationSeconds: null
    };

    const existing = libraryItemsByPlugin[mediaPluginId] ?? [];
    applyMediaLibraryItems([optimisticItem, ...existing]);

    try {
      const formData = new FormData();
      formData.set("file", selected);

      const response = await fetchFn(`${mediaEndpoint}/upload`, {
        method: "POST",
        body: formData
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to upload media (${response.status})`);
        throw new Error(errorMessage);
      }

      const refreshResult = await loadMediaLibrary({
        surfaceErrors: true,
        preserveExisting: true,
        failureMessagePrefix: `Uploaded ${selected.name}, but media refresh failed`
      });

      if (!refreshResult.ok) {
        return;
      }

      setMessage(`Uploaded ${selected.name}.`);
    } catch (error) {
      applyMediaLibraryItems(existing);
      setMessage(error instanceof Error ? error.message : "Could not upload media.");
    } finally {
      addingContentId = null;
    }
  };

  const loadPlugins = async () => {
    try {
      const response = await fetchFn(pluginEndpoint, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch plugins (${response.status})`);
      }

      const payload = (await response.json()) as {
        plugins?: PluginSummary[];
      };

      const fetchedPlugins = payload.plugins ?? [];
      plugins =
        fetchedPlugins.length > 0
          ? fetchedPlugins
          : [fallbackPlugin, fallbackSongsPlugin, fallbackImagesPlugin, fallbackMediaPlugin];
    } catch {
      plugins = [fallbackPlugin, fallbackSongsPlugin, fallbackImagesPlugin, fallbackMediaPlugin];
    }

    if (!plugins.some((plugin) => plugin.id === customSlidesPluginId)) {
      plugins = [...plugins, fallbackPlugin];
    }

    if (!plugins.some((plugin) => plugin.id === songsPluginId)) {
      plugins = [...plugins, fallbackSongsPlugin];
    }

    if (!plugins.some((plugin) => plugin.id === imagesPluginId)) {
      plugins = [...plugins, fallbackImagesPlugin];
    }

    if (!plugins.some((plugin) => plugin.id === mediaPluginId)) {
      plugins = [...plugins, fallbackMediaPlugin];
    }

    refreshLibraryItems(plugins);
    await Promise.all([
      loadCustomSlidesLibrary(),
      loadSongsLibrary({ query: songsSearchQuery }),
      loadImagesLibrary(),
      loadMediaLibrary()
    ]);

    if (!selectedPluginId || !plugins.some((plugin) => plugin.id === selectedPluginId)) {
      selectedPluginId = plugins[0]?.id ?? null;
    }
  };

  return {
    get plugins() {
      return plugins;
    },
    get selectedPluginId() {
      return selectedPluginId;
    },
    get libraryItemsByPlugin() {
      return libraryItemsByPlugin;
    },
    get imageGroupOptions() {
      return imageGroupOptions;
    },
    get songsSearchQuery() {
      return songsSearchQuery;
    },
    get addingContentId() {
      return addingContentId;
    },
    get deletingCustomSlidesId() {
      return deletingCustomSlidesId;
    },
    get deletingSongId() {
      return deletingSongId;
    },
    get deletingImageId() {
      return deletingImageId;
    },
    get deletingMediaId() {
      return deletingMediaId;
    },
    get deletingContentId() {
      return deletingCustomSlidesId ?? deletingSongId ?? deletingImageId ?? deletingMediaId;
    },
    get assigningImageId() {
      return assigningImageId;
    },
    get creatingImageGroup() {
      return creatingImageGroup;
    },
    get contentTitleById() {
      return contentTitleById;
    },
    setAddingContentId,
    selectPlugin,
    handleSongSearchQueryChange,
    registerContentTitle,
    registerPreviewTitles,
    loadPlugins,
    loadCustomSlidesLibrary,
    loadSongsLibrary,
    loadImagesLibrary,
    loadMediaLibrary,
    uploadImage,
    uploadMedia,
    createImageGroup,
    assignImageGroup,
    deleteCustomSlidesSet,
    deleteSong,
    deleteImage,
    deleteMedia
  };
};
