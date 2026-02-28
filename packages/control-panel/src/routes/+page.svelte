<script lang="ts">
  import { TransitionType } from "@worship-presenter/core";
  import TopNav from "$lib/components/TopNav.svelte";
  import LibraryPanel from "$lib/components/LibraryPanel.svelte";
  import ServiceBuilder from "$lib/components/ServiceBuilder.svelte";
  import ScreenManagementPanel from "$lib/components/ScreenManagementPanel.svelte";
  import PreviewPane from "$lib/components/PreviewPane.svelte";
  import LiveControls from "$lib/components/LiveControls.svelte";
  import CustomSlidesEditor from "$lib/components/CustomSlidesEditor.svelte";
  import SongsEditor from "$lib/components/SongsEditor.svelte";
  import ThemeManager, { type ThemeManagerState } from "$lib/components/ThemeManager.svelte";
  import type { ThemeEditorPayload } from "$lib/components/ThemeEditor.svelte";
  import type {
    AddToServiceInput,
    ControlConnectionStatus,
    ControlLiveState,
    ImageGroupSummary,
    LibraryItemSummary,
    PluginSummary,
    ScreenSummary,
    ServiceItemSummary,
    ServiceSummary,
    ServiceWithItems,
    ThemeDetail,
    ThemeSummary,
    ViewTemplateOption
  } from "$lib/types";

  const pluginEndpoint = "/api/plugins";
  const customSlidesEndpoint = "/api/plugins/custom-slides";
  const songsEndpoint = "/api/plugins/songs";
  const imagesEndpoint = "/api/plugins/images";
  const mediaEndpoint = "/api/plugins/media";
  const themesEndpoint = "/api/themes";
  const servicesEndpoint = "/api/services";
  const generateUUID = (): string => {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }

    const bytes = new Uint8Array(16);

    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 16; i++) {
        bytes[i] = (Math.random() * 256) >>> 0;
      }
    }

    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;

    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  };

  const liveEndpoint = "/api/live";
  const screensEndpoint = "/api/screens";
  const viewTemplatesEndpoint = "/api/view-templates";
  const transitionSettingsEndpoint = "/api/settings/transition";
  const reconnectDelayMs = 1_500;
  const customSlidesPluginId = "custom-slides";
  const songsPluginId = "songs";
  const imagesPluginId = "images";
  const mediaPluginId = "media";
  const defaultViewTemplates: ViewTemplateOption[] = [
    {
      id: "main-projector",
      label: "Main Projector",
      description: "Theme background, text, and plugin media",
      previewHtml:
        '<div style="width:100%;height:100%;display:grid;place-items:center;background:linear-gradient(145deg,#1e293b,#0f172a);color:#fff;border-radius:0.5rem;"><strong style="font-size:0.85rem">Main</strong></div>'
    },
    {
      id: "stage-monitor",
      label: "Stage Monitor",
      description: "Current text with next preview and section label",
      previewHtml:
        '<div style="width:100%;height:100%;display:grid;grid-template-rows:auto 1fr auto;padding:.35rem;background:#020617;color:#dbeafe;border-radius:0.5rem;"><small style="opacity:.78">Verse 1</small><div style="display:grid;place-items:center;font-size:.55rem;text-align:center">Current</div><small style="opacity:.7">Next…</small></div>'
    },
    {
      id: "lyrics-only",
      label: "Lyrics Only",
      description: "Plain dark background with text only",
      previewHtml:
        '<div style="width:100%;height:100%;display:grid;place-items:center;background:#000;color:#fff;border-radius:0.5rem;"><strong style="font-size:0.85rem">Lyrics</strong></div>'
    }
  ];
  const songSectionTypeOrder: SongSectionType[] = ["verse", "chorus", "bridge", "pre-chorus", "tag", "intro", "outro"];

  const initialLiveState: ControlLiveState = {
    state: "idle",
    slide: null,
    blanked: false,
    transitionType: TransitionType.Fade,
    transitionDurationMs: 300,
    mediaPlaybackState: {
      mediaId: null,
      playbackState: "stopped",
      updatedAt: new Date(0).toISOString()
    }
  };

  const fallbackPlugin: PluginSummary = {
    id: "custom-slides",
    name: "custom-slides",
    version: "0.1.0",
    label: "Custom Slides",
    description: "Create text slides"
  };

  const fallbackSongsPlugin: PluginSummary = {
    id: songsPluginId,
    name: songsPluginId,
    version: "0.1.0",
    label: "Songs",
    description: "Verse-structured song library"
  };

  const fallbackImagesPlugin: PluginSummary = {
    id: imagesPluginId,
    name: imagesPluginId,
    version: "0.1.0",
    label: "Images",
    description: "Upload images and organize them into groups"
  };

  const fallbackMediaPlugin: PluginSummary = {
    id: mediaPluginId,
    name: mediaPluginId,
    version: "0.1.0",
    label: "Media",
    description: "Upload video and audio files"
  };

  const defaultLibraryTitlesByPlugin: Record<string, string[]> = {
    "custom-slides": ["Welcome", "Announcements", "Benediction"],
    songs: ["Amazing Grace", "How Great Is Our God", "Doxology"],
    media: ["Intro Video", "Countdown", "Closing Audio"]
  };

  type PendingConfirmationAction =
    | {
        type: "remove-service-item";
        itemId: string;
        title: string;
      }
    | {
        type: "delete-custom-slides";
        item: LibraryItemSummary;
      }
    | {
        type: "delete-song";
        item: LibraryItemSummary;
      }
    | {
        type: "delete-image";
        item: LibraryItemSummary;
      }
    | {
        type: "delete-media";
        item: LibraryItemSummary;
      }
    | {
        type: "delete-theme";
        themeId: string;
        title: string;
      };

  interface EditableSongSection {
    id: string;
    type: SongSectionType;
    label: string;
    lyrics: string;
  }

  interface ImageApiRecord {
    id: string;
    filename: string;
    path: string;
    groupId: string | null;
    groupName: string | null;
    createdAt: string;
  }

  interface ImageGroupApiRecord {
    id: string;
    name: string;
    createdAt: string;
  }

  interface SongApiSection {
    id?: string;
    type: SongSectionType;
    label: string;
    lyrics: string;
    order: number;
  }

  interface SongApiSummary {
    id: string;
    title: string;
    author: string | null;
    key: string | null;
    copyright: string | null;
    createdAt: string;
    updatedAt: string;
    sectionCount: number;
  }

  interface SongApiRecord extends SongApiSummary {
    sections: SongApiSection[];
  }

  interface MediaApiRecord {
    id: string;
    filename: string;
    path: string;
    mimeType: string;
    mediaType: "video" | "audio";
    duration: number | null;
    createdAt: string;
  }

  type SongSectionType = "verse" | "chorus" | "bridge" | "pre-chorus" | "tag" | "intro" | "outro";

  interface ServiceItemsSnapshot {
    items: ServiceItemSummary[];
    selectedItemId: string | null;
  }

  interface SavedServiceSummary {
    fileName: string;
    serviceName: string;
    savedAt: string;
    itemCount: number;
  }

  interface PersistedPreviewItem {
    order: number;
    pluginType: string;
    contentId: string;
    themeId: string | null;
    title: string;
    metadata: unknown;
    warnings: string[];
    hasWarning: boolean;
  }

  interface PersistedServicePreview {
    fileName: string;
    serviceName: string;
    savedAt: string;
    itemCount: number;
    warningCount: number;
    items: PersistedPreviewItem[];
  }

  interface PendingConfirmationCopy {
    title: string;
    message: string;
    confirmLabel: string;
  }

  const normalizeMediaId = (value: string | null | undefined): string | null => {
    if (typeof value !== "string") {
      return null;
    }

    const trimmed = value.trim();

    if (/^[1-9]\d*$/.test(trimmed)) {
      return trimmed;
    }

    const prefixed = trimmed.match(/^media:(\d+)$/);

    if (prefixed?.[1]) {
      return prefixed[1];
    }

    return null;
  };

  let plugins = $state<PluginSummary[]>([]);
  let selectedPluginId = $state<string | null>(null);
  let libraryItemsByPlugin = $state<Record<string, LibraryItemSummary[]>>({});

  let themes = $state<ThemeSummary[]>([]);
  let themeUpdatingItemId = $state<string | null>(null);
  let themeManagerOpen = $state(false);
  let themeManagerLoading = $state(false);
  let themeManagerSaving = $state(false);
  let themeManagerDeletingThemeId = $state<string | null>(null);
  let themeManagerErrorMessage = $state<string | null>(null);
  let themeEditorOpen = $state(false);
  let themeEditorMode = $state<"create" | "edit">("create");
  let editingTheme = $state<ThemeDetail | null>(null);

  let customSlidesEditorOpen = $state(false);
  let customSlidesEditorMode = $state<"create" | "edit">("create");
  let customSlidesEditingSetId = $state<string | null>(null);
  let customSlidesEditorTitle = $state("");
  let customSlidesEditorSlides = $state<Array<{ id: string; text: string }>>([]);
  let customSlidesSaving = $state(false);
  let deletingCustomSlidesId = $state<string | null>(null);

  let songsEditorOpen = $state(false);
  let songsEditorMode = $state<"create" | "edit">("create");
  let songsEditingId = $state<string | null>(null);
  let songsEditorTitle = $state("");
  let songsEditorAuthor = $state("");
  let songsEditorKey = $state("");
  let songsEditorCopyright = $state("");
  let songsEditorSections = $state<EditableSongSection[]>([]);
  let songsSaving = $state(false);
  let deletingSongId = $state<string | null>(null);
  let deletingImageId = $state<string | null>(null);
  let deletingMediaId = $state<string | null>(null);
  let songsSearchQuery = $state("");
  let songsSearchRequestSequence = 0;

  let imageLibraryRequestSequence = 0;

  let imageGroupOptions = $state<ImageGroupSummary[]>([]);
  let creatingImageGroup = $state(false);
  let assigningImageId = $state<string | null>(null);
  let currentService = $state<ServiceSummary | null>(null);
  let serviceItems = $state<ServiceItemSummary[]>([]);
  let selectedServiceItemId = $state<string | null>(null);

  let screens = $state<ScreenSummary[]>([]);
  let viewTemplates = $state<ViewTemplateOption[]>(defaultViewTemplates);
  let updatingScreenTemplateId = $state<string | null>(null);
  let renamingScreenId = $state<string | null>(null);

  let isCreatingService = $state(false);
  let addingContentId = $state<string | null>(null);
  let removingServiceItemId = $state<string | null>(null);
  let serviceSaving = $state(false);
  let serviceLoading = $state(false);
  let savedServicesLoading = $state(false);
  let savedServices = $state<SavedServiceSummary[]>([]);
  let selectedSavedFileName = $state<string | null>(null);
  let loadPreview = $state<PersistedServicePreview | null>(null);
  let loadDialogOpen = $state(false);
  let saveConfirmationMessage = $state<string | null>(null);
  let loadConfirmationMessage = $state<string | null>(null);
  let serviceMessage = $state<string | null>(null);
  let pendingConfirmationAction = $state<PendingConfirmationAction | null>(null);

  let contentTitleById = $state<Record<string, string>>({});

  let connectionStatus = $state<ControlConnectionStatus>("connecting");
  let liveState = $state<ControlLiveState>(initialLiveState);

  let websocket: WebSocket | null = null;
  let reconnectTimer = $state<ReturnType<typeof setTimeout> | null>(null);
  let transitionUpdating = $state(false);
  let mediaPlaybackUpdating = $state(false);

  const parseScreenSummary = (value: unknown): ScreenSummary | null => {
    if (typeof value !== "object" || value === null) {
      return null;
    }

    const candidate = value as Record<string, unknown>;
    const screenId = typeof candidate.screenId === "string" ? candidate.screenId.trim() : "";
    const screenName = typeof candidate.screenName === "string" ? candidate.screenName.trim() : "";
    const assignedTemplate = typeof candidate.assignedTemplate === "string" ? candidate.assignedTemplate.trim() : "";
    const connectionStatus = candidate.connectionStatus;

    if (
      screenId.length === 0 ||
      screenName.length === 0 ||
      assignedTemplate.length === 0 ||
      (connectionStatus !== "online" && connectionStatus !== "offline")
    ) {
      return null;
    }

    const clientId = typeof candidate.clientId === "string" ? candidate.clientId : candidate.clientId === null ? null : null;

    return {
      screenId,
      screenName,
      assignedTemplate,
      connectionStatus,
      clientId
    };
  };

  const parseViewTemplateOption = (value: unknown): ViewTemplateOption | null => {
    if (typeof value !== "object" || value === null) {
      return null;
    }

    const candidate = value as Record<string, unknown>;
    const id = typeof candidate.id === "string" ? candidate.id.trim() : "";
    const name = typeof candidate.name === "string" ? candidate.name.trim() : "";

    if (id.length === 0 || name.length === 0) {
      return null;
    }

    const description = typeof candidate.description === "string" ? candidate.description.trim() : "";
    const previewHtml = typeof candidate.previewHtml === "string" ? candidate.previewHtml.trim() : "";

    return {
      id,
      label: name,
      ...(description.length > 0 ? { description } : {}),
      ...(previewHtml.length > 0 ? { previewHtml } : {})
    };
  };

  const sortScreens = (items: ScreenSummary[]): ScreenSummary[] => {
    return [...items].sort((left, right) => left.screenName.localeCompare(right.screenName, undefined, { sensitivity: "base" }));
  };

  const getOrCreateControlClientId = (): string => {
    const storageKey = "worship-presenter.control-client-id";

    try {
      const existing = localStorage.getItem(storageKey);

      if (existing && existing.trim().length > 0) {
        return existing.trim();
      }

      const created = `control-${generateUUID()}`;
      localStorage.setItem(storageKey, created);
      return created;
    } catch {
      return `control-${generateUUID()}`;
    }
  };

  const wsProtocol = $derived.by(() => (location.protocol === "https:" ? "wss:" : "ws:"));
  const wsUrl = $derived.by(() => {
    const url = new URL(`${wsProtocol}//${location.host}/ws`);
    url.searchParams.set("type", "control");
    url.searchParams.set("clientId", getOrCreateControlClientId());
    return url.toString();
  });
  const isConnected = $derived.by(() => connectionStatus === "connected");

  const pendingConfirmationCopy = $derived.by<PendingConfirmationCopy | null>(() => {
    if (!pendingConfirmationAction) {
      return null;
    }

    if (pendingConfirmationAction.type === "remove-service-item") {
      return {
        title: "Confirm service item removal",
        message: `Remove "${pendingConfirmationAction.title}" from this service?`,
        confirmLabel: "Remove"
      };
    }

    if (pendingConfirmationAction.type === "delete-custom-slides") {
      return {
        title: "Confirm custom slide deletion",
        message: `Delete "${pendingConfirmationAction.item.title}"? This cannot be undone.`,
        confirmLabel: "Delete"
      };
    }

    if (pendingConfirmationAction.type === "delete-song") {
      return {
        title: "Confirm song deletion",
        message: `Delete "${pendingConfirmationAction.item.title}"? This cannot be undone.`,
        confirmLabel: "Delete"
      };
    }

    if (pendingConfirmationAction.type === "delete-image") {
      return {
        title: "Confirm image deletion",
        message: `Delete "${pendingConfirmationAction.item.title}"? This cannot be undone.`,
        confirmLabel: "Delete"
      };
    }

    if (pendingConfirmationAction.type === "delete-media") {
      return {
        title: "Confirm media deletion",
        message: `Delete "${pendingConfirmationAction.item.title}"? This cannot be undone.`,
        confirmLabel: "Delete"
      };
    }

    return {
      title: "Confirm theme deletion",
      message: `Delete "${pendingConfirmationAction.title}"? This cannot be undone.`,
      confirmLabel: "Delete"
    };
  });

  const pendingConfirmationOpen = $derived.by(() => pendingConfirmationCopy !== null);

  const serviceDialogsOpen = $derived.by(() => loadDialogOpen);

  const themeManagerState = $derived.by(
    (): ThemeManagerState => ({
      themes,
      loading: themeManagerLoading,
      deletingThemeId: themeManagerDeletingThemeId,
      saving: themeManagerSaving,
      errorMessage: themeManagerErrorMessage,
      editorOpen: themeEditorOpen,
      editorMode: themeEditorMode,
      editingTheme
    })
  );

  const resolveServiceItemTitle = (item: ServiceItemSummary): string => {
    if (item.pluginType === customSlidesPluginId) {
      const directKey = `${customSlidesPluginId}:${item.contentId}`;

      if (contentTitleById[directKey]) {
        return contentTitleById[directKey]!;
      }

      const fallbackKey = `${customSlidesPluginId}:custom-slides:${item.contentId}`;

      if (contentTitleById[fallbackKey]) {
        return contentTitleById[fallbackKey]!;
      }
    }

    if (item.pluginType === songsPluginId) {
      const directKey = `${songsPluginId}:${item.contentId}`;

      if (contentTitleById[directKey]) {
        return contentTitleById[directKey]!;
      }

      const fallbackKey = `${songsPluginId}:songs:${item.contentId}`;

      if (contentTitleById[fallbackKey]) {
        return contentTitleById[fallbackKey]!;
      }
    }

    if (item.pluginType === imagesPluginId) {
      const directKey = `${imagesPluginId}:${item.contentId}`;

      if (contentTitleById[directKey]) {
        return contentTitleById[directKey]!;
      }

      const fallbackKey = `${imagesPluginId}:images:${item.contentId}`;

      if (contentTitleById[fallbackKey]) {
        return contentTitleById[fallbackKey]!;
      }
    }

    if (item.pluginType === mediaPluginId) {
      const directKey = `${mediaPluginId}:${item.contentId}`;

      if (contentTitleById[directKey]) {
        return contentTitleById[directKey]!;
      }

      const fallbackKey = `${mediaPluginId}:media:${item.contentId}`;

      if (contentTitleById[fallbackKey]) {
        return contentTitleById[fallbackKey]!;
      }
    }

    return contentTitleById[item.contentId] ?? item.contentId;
  };

  const mapServiceItem = (item: ServiceItemSummary): ServiceItemSummary => {
    return {
      ...item,
      title: resolveServiceItemTitle(item)
    };
  };

  const createEditorSlide = (text = ""): { id: string; text: string } => {
    return {
      id: generateUUID(),
      text
    };
  };

  const formatSectionTypeLabel = (sectionType: SongSectionType): string => {
    return sectionType
      .split("-")
      .map((segment: string) => segment[0]?.toUpperCase() + segment.slice(1))
      .join(" ");
  };

  const createSongEditorSection = (
    sectionType: SongSectionType = "verse",
    overrides: Partial<EditableSongSection> = {}
  ): EditableSongSection => {
    return {
      id: overrides.id ?? generateUUID(),
      type: sectionType,
      label: overrides.label ?? `${formatSectionTypeLabel(sectionType)} ${songsEditorSections.length + 1}`,
      lyrics: overrides.lyrics ?? ""
    };
  };

  const toImageGroupSummary = (
    group: ImageGroupApiRecord,
    imageCountByGroupId: Map<string, number>
  ): ImageGroupSummary => {
    return {
      id: group.id,
      name: group.name,
      createdAt: group.createdAt,
      imageCount: imageCountByGroupId.get(group.id) ?? 0
    };
  };

  const toImageGroupLibraryItem = (group: ImageGroupSummary): LibraryItemSummary => {
    return {
      id: `group:${group.id}`,
      title: group.name,
      pluginType: imagesPluginId,
      slideCount: group.imageCount,
      createdAt: group.createdAt,
      updatedAt: group.createdAt,
      kind: "group",
      groupId: group.id,
      groupName: group.name
    };
  };

  const toImageLibraryItem = (image: ImageApiRecord): LibraryItemSummary => {
    return {
      id: image.id,
      title: image.filename,
      pluginType: imagesPluginId,
      slideCount: 1,
      createdAt: image.createdAt,
      updatedAt: image.createdAt,
      thumbnailUrl: image.path,
      groupId: image.groupId,
      groupName: image.groupName,
      kind: "image"
    };
  };

  const applyImagesLibraryItems = (items: LibraryItemSummary[], groups: ImageGroupSummary[]) => {
    libraryItemsByPlugin = {
      ...libraryItemsByPlugin,
      [imagesPluginId]: items
    };

    imageGroupOptions = groups;

    const nextTitles = { ...contentTitleById };

    Object.keys(nextTitles).forEach((key) => {
      if (key.startsWith(`${imagesPluginId}:`)) {
        delete nextTitles[key];
      }
    });

    items.forEach((item) => {
      nextTitles[`${imagesPluginId}:${item.id}`] = item.title;
    });

    contentTitleById = nextTitles;
  };

  const removeImageLibraryItem = (imageId: string): LibraryItemSummary[] => {
    const existing = libraryItemsByPlugin[imagesPluginId] ?? [];
    const next = existing.filter((item) => item.id !== imageId);

    libraryItemsByPlugin = {
      ...libraryItemsByPlugin,
      [imagesPluginId]: next
    };

    return existing;
  };

  const applySongsLibraryItems = (items: LibraryItemSummary[]) => {
    libraryItemsByPlugin = {
      ...libraryItemsByPlugin,
      [songsPluginId]: items
    };

    const nextTitles = { ...contentTitleById };

    Object.keys(nextTitles).forEach((key) => {
      if (key.startsWith(`${songsPluginId}:`)) {
        delete nextTitles[key];
      }
    });

    items.forEach((item) => {
      nextTitles[`${songsPluginId}:${item.id}`] = item.title;
    });

    contentTitleById = nextTitles;
  };

  const removeSongLibraryItem = (songId: string): LibraryItemSummary[] => {
    const existing = libraryItemsByPlugin[songsPluginId] ?? [];
    const next = existing.filter((item) => item.id !== songId);
    applySongsLibraryItems(next);
    return existing;
  };

  const toSongLibraryItem = (song: SongApiSummary): LibraryItemSummary => {
    return {
      id: song.id,
      title: song.title,
      pluginType: songsPluginId,
      slideCount: song.sectionCount,
      createdAt: song.createdAt,
      updatedAt: song.updatedAt
    };
  };

  const mapCustomSlidesLibraryItems = (
    slideSets: Array<{ id: string; title: string; slideCount: number; createdAt: string; updatedAt: string }>
  ): LibraryItemSummary[] => {
    return slideSets.map((slideSet) => ({
      id: slideSet.id,
      title: slideSet.title,
      pluginType: customSlidesPluginId,
      slideCount: slideSet.slideCount,
      createdAt: slideSet.createdAt,
      updatedAt: slideSet.updatedAt
    }));
  };

  interface LoadCustomSlidesLibraryOptions {
    surfaceErrors?: boolean;
    preserveExisting?: boolean;
    failureMessagePrefix?: string;
  }

  interface LoadCustomSlidesLibraryResult {
    ok: boolean;
    items: LibraryItemSummary[];
  }

  interface LoadSongsLibraryOptions {
    query?: string;
    surfaceErrors?: boolean;
    preserveExisting?: boolean;
    failureMessagePrefix?: string;
  }

  interface LoadSongsLibraryResult {
    ok: boolean;
    items: LibraryItemSummary[];
  }

  interface LoadMediaLibraryOptions {
    surfaceErrors?: boolean;
    preserveExisting?: boolean;
    failureMessagePrefix?: string;
  }

  interface LoadMediaLibraryResult {
    ok: boolean;
    items: LibraryItemSummary[];
  }

  const toMediaLibraryItem = (media: MediaApiRecord): LibraryItemSummary => {
    const mediaLabel = media.mediaType === "video" ? "Video" : "Audio";

    return {
      id: media.id,
      title: media.filename,
      pluginType: mediaPluginId,
      slideCount: 1,
      createdAt: media.createdAt,
      updatedAt: media.createdAt,
      kind: media.mediaType,
      mimeType: media.mimeType,
      mediaType: media.mediaType,
      mediaTypeLabel: mediaLabel,
      durationSeconds: media.duration,
      thumbnailUrl: media.mediaType === "video" ? media.path : undefined
    };
  };

  const applyMediaLibraryItems = (items: LibraryItemSummary[]) => {
    libraryItemsByPlugin = {
      ...libraryItemsByPlugin,
      [mediaPluginId]: items
    };

    const nextTitles = { ...contentTitleById };

    Object.keys(nextTitles).forEach((key) => {
      if (key.startsWith(`${mediaPluginId}:`)) {
        delete nextTitles[key];
      }
    });

    items.forEach((item) => {
      nextTitles[`${mediaPluginId}:${item.id}`] = item.title;
    });

    contentTitleById = nextTitles;
  };

  const removeMediaLibraryItem = (mediaId: string): LibraryItemSummary[] => {
    const existing = libraryItemsByPlugin[mediaPluginId] ?? [];
    const next = existing.filter((item) => item.id !== mediaId);
    applyMediaLibraryItems(next);
    return existing;
  };

  const loadMediaLibrary = async (options: LoadMediaLibraryOptions = {}): Promise<LoadMediaLibraryResult> => {
    const { surfaceErrors = false, preserveExisting = false, failureMessagePrefix } = options;

    try {
      const response = await fetch(mediaEndpoint, {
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
        serviceMessage = `${failureMessagePrefix ?? "Could not refresh media library"}: ${message}.`;
      }

      return {
        ok: false,
        items: libraryItemsByPlugin[mediaPluginId] ?? []
      };
    }
  };

  interface LoadImagesLibraryOptions {
    surfaceErrors?: boolean;
    preserveExisting?: boolean;
    failureMessagePrefix?: string;
  }

  interface LoadImagesLibraryResult {
    ok: boolean;
    items: LibraryItemSummary[];
    groups: ImageGroupSummary[];
  }

  const isTempLibraryId = (value: string): boolean => value.startsWith("temp-image:") || value.startsWith("temp-media:");

  const loadSongsLibrary = async (options: LoadSongsLibraryOptions = {}): Promise<LoadSongsLibraryResult> => {
    const { query = songsSearchQuery, surfaceErrors = false, preserveExisting = false, failureMessagePrefix } = options;
    const search = query.trim();
    const endpoint = search.length > 0 ? `${songsEndpoint}/search?q=${encodeURIComponent(search)}` : songsEndpoint;
    const requestSequence = ++songsSearchRequestSequence;

    try {
      const response = await fetch(endpoint, {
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
        serviceMessage = `${failureMessagePrefix ?? "Could not refresh songs library"}: ${message}.`;
      }

      return {
        ok: false,
        items: libraryItemsByPlugin[songsPluginId] ?? []
      };
    }
  };

  const loadImagesLibrary = async (options: LoadImagesLibraryOptions = {}): Promise<LoadImagesLibraryResult> => {
    const { surfaceErrors = false, preserveExisting = false, failureMessagePrefix } = options;
    const requestSequence = ++imageLibraryRequestSequence;

    try {
      const response = await fetch(imagesEndpoint, {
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
        serviceMessage = `${failureMessagePrefix ?? "Could not refresh images library"}: ${message}.`;
      }

      return {
        ok: false,
        items: libraryItemsByPlugin[imagesPluginId] ?? [],
        groups: imageGroupOptions
      };
    }
  };

  const applyCustomSlidesLibraryItems = (mapped: LibraryItemSummary[]) => {
    libraryItemsByPlugin = {
      ...libraryItemsByPlugin,
      [customSlidesPluginId]: mapped
    };

    const nextTitles = { ...contentTitleById };

    Object.keys(nextTitles).forEach((key) => {
      if (key.startsWith(`${customSlidesPluginId}:`)) {
        delete nextTitles[key];
      }
    });

    mapped.forEach((item) => {
      nextTitles[`${customSlidesPluginId}:${item.id}`] = item.title;
    });

    contentTitleById = nextTitles;
  };

  const removeCustomSlidesLibraryItem = (slideSetId: string): LibraryItemSummary[] => {
    const existing = libraryItemsByPlugin[customSlidesPluginId] ?? [];
    const next = existing.filter((item) => item.id !== slideSetId);
    applyCustomSlidesLibraryItems(next);
    return existing;
  };

  const buildLibraryItemsForPlugin = (plugin: PluginSummary): LibraryItemSummary[] => {
    const predefinedTitles = defaultLibraryTitlesByPlugin[plugin.id] ?? [
      `${plugin.label} Item 1`,
      `${plugin.label} Item 2`
    ];

    return predefinedTitles.map((title, index) => ({
      id: `${plugin.id}:${index + 1}`,
      title,
      pluginType: plugin.id
    }));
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
        const contentKey =
          item.pluginType === customSlidesPluginId
            ? `${customSlidesPluginId}:${item.id}`
            : item.pluginType === songsPluginId
              ? `${songsPluginId}:${item.id}`
              : item.pluginType === imagesPluginId
                ? `${imagesPluginId}:${item.id}`
                : item.pluginType === mediaPluginId
                  ? `${mediaPluginId}:${item.id}`
                  : item.id;
        nextTitles[contentKey] = item.title;
      });

    contentTitleById = nextTitles;
  };

  const loadCustomSlidesLibrary = async (
    options: LoadCustomSlidesLibraryOptions = {}
  ): Promise<LoadCustomSlidesLibraryResult> => {
    const { surfaceErrors = false, preserveExisting = false, failureMessagePrefix } = options;

    try {
      const response = await fetch(customSlidesEndpoint, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load custom slides (${response.status})`);
      }

      const payload = (await response.json()) as {
        slideSets?: Array<{ id: string; title: string; slideCount: number; createdAt: string; updatedAt: string }>;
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
        serviceMessage = `${failureMessagePrefix ?? "Could not refresh custom slides library"}: ${message}.`;
      }

      return {
        ok: false,
        items: libraryItemsByPlugin[customSlidesPluginId] ?? []
      };
    }
  };


  const isObjectRecord = (value: unknown): value is Record<string, unknown> => {
    return typeof value === "object" && value !== null;
  };

  const parseThemeSummary = (value: unknown): ThemeSummary | null => {
    if (!isObjectRecord(value)) {
      return null;
    }

    const id =
      typeof value.id === "string"
        ? value.id.trim()
        : typeof value.id === "number" && Number.isInteger(value.id) && value.id > 0
          ? String(value.id)
          : "";
    const name = typeof value.name === "string" ? value.name.trim() : "";

    if (id.length === 0 || name.length === 0) {
      return null;
    }

    return {
      id,
      name
    };
  };

  const parseThemeDetail = (value: unknown): ThemeDetail | null => {
    if (!isObjectRecord(value)) {
      return null;
    }

    const summary = parseThemeSummary(value);

    if (!summary) {
      return null;
    }

    const backgroundType = value.backgroundType;

    if (backgroundType !== "solid" && backgroundType !== "gradient" && backgroundType !== "image") {
      return null;
    }

    const fontFamily = typeof value.fontFamily === "string" ? value.fontFamily.trim() : "";
    const fontColor = typeof value.fontColor === "string" ? value.fontColor.trim() : "";
    const textAlign = value.textAlign;
    const fontSize = typeof value.fontSize === "number" && Number.isFinite(value.fontSize) ? value.fontSize : null;

    if (
      fontFamily.length === 0 ||
      fontColor.length === 0 ||
      fontSize === null ||
      (textAlign !== "left" && textAlign !== "center" && textAlign !== "right")
    ) {
      return null;
    }

    const detail: ThemeDetail = {
      ...summary,
      backgroundType,
      fontFamily,
      fontSize,
      fontColor,
      textAlign,
      isDefault: value.isDefault === true
    };

    if (backgroundType === "solid") {
      if (typeof value.backgroundColor !== "string" || value.backgroundColor.trim().length === 0) {
        return null;
      }

      detail.backgroundColor = value.backgroundColor;
      return detail;
    }

    if (backgroundType === "gradient") {
      if (!isObjectRecord(value.backgroundGradient)) {
        return null;
      }

      const gradientType = value.backgroundGradient.type;
      const colors = value.backgroundGradient.colors;
      const angleRaw = value.backgroundGradient.angle;

      if ((gradientType !== "linear" && gradientType !== "radial") || !Array.isArray(colors)) {
        return null;
      }

      const normalizedColors = colors
        .map((color) => (typeof color === "string" ? color.trim() : ""))
        .filter((color) => color.length > 0);

      if (normalizedColors.length < 2 || normalizedColors.length !== colors.length) {
        return null;
      }

      detail.backgroundGradient = {
        type: gradientType,
        colors: normalizedColors,
        angle: typeof angleRaw === "number" && Number.isFinite(angleRaw) ? angleRaw : undefined
      };

      return detail;
    }

    if (typeof value.backgroundImage !== "string" || value.backgroundImage.trim().length === 0) {
      return null;
    }

    detail.backgroundImage = value.backgroundImage.trim();
    return detail;
  };

  const loadThemes = async (): Promise<boolean> => {
    themeManagerLoading = true;

    try {
      const response = await fetch(themesEndpoint, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load themes (${response.status})`);
      }

      const payload = (await readJsonSafely(response)) as {
        themes?: unknown[];
      } | null;

      themes = (payload?.themes ?? []).map((theme) => parseThemeSummary(theme)).filter((theme): theme is ThemeSummary => theme !== null);

      if (themeManagerOpen) {
        themeManagerErrorMessage = null;
      }

      return true;
    } catch (error) {
      themes = [];

      if (themeManagerOpen) {
        themeManagerErrorMessage = error instanceof Error ? error.message : "Could not load themes.";
      }

      return false;
    } finally {
      themeManagerLoading = false;
    }
  };

  const readJsonSafely = async (inputResponse: Response): Promise<unknown | null> => {
    const parseFrom = async (candidate: Response): Promise<unknown | null> => {
      try {
        return await candidate.json();
      } catch {
        try {
          const raw = await candidate.text();

          if (raw.trim().length === 0) {
            return null;
          }

          return JSON.parse(raw);
        } catch {
          return null;
        }
      }
    };

    if (!inputResponse.bodyUsed) {
      try {
        const parsedFromClone = await parseFrom(inputResponse.clone());

        if (parsedFromClone !== null) {
          return parsedFromClone;
        }
      } catch {
        // Fall through and try original response.
      }
    }

    return parseFrom(inputResponse);
  };

  const parseServiceSummary = (value: unknown): ServiceSummary | null => {
    if (!isObjectRecord(value)) {
      return null;
    }

    const rawId = value.id;
    const id =
      typeof rawId === "string"
        ? rawId.trim()
        : typeof rawId === "number" && Number.isInteger(rawId) && rawId > 0
          ? String(rawId)
          : "";
    const name = typeof value.name === "string" ? value.name.trim() : "";
    const createdAtRaw = typeof value.createdAt === "string" ? value.createdAt.trim() : "";
    const updatedAtRaw = typeof value.updatedAt === "string" ? value.updatedAt.trim() : "";

    if (id.length === 0 || name.length === 0) {
      return null;
    }

    const nowIso = new Date().toISOString();

    return {
      id,
      name,
      createdAt: createdAtRaw.length > 0 ? createdAtRaw : nowIso,
      updatedAt: updatedAtRaw.length > 0 ? updatedAtRaw : nowIso
    };
  };

  const parseServiceSummaryFromHeaders = (response: Response): ServiceSummary | null => {
    const id = response.headers.get("x-service-id")?.trim() ?? "";
    const name = response.headers.get("x-service-name")?.trim() ?? "";
    const createdAt = response.headers.get("x-service-created-at")?.trim() ?? "";
    const updatedAt = response.headers.get("x-service-updated-at")?.trim() ?? "";

    if (id.length === 0 || name.length === 0 || createdAt.length === 0 || updatedAt.length === 0) {
      return null;
    }

    return {
      id,
      name,
      createdAt,
      updatedAt
    };
  };

  const parseSavedServiceSummary = (value: unknown): SavedServiceSummary | null => {
    if (!isObjectRecord(value)) {
      return null;
    }

    const fileName = typeof value.fileName === "string" ? value.fileName.trim() : "";
    const serviceName = typeof value.serviceName === "string" ? value.serviceName.trim() : "";
    const savedAt = typeof value.savedAt === "string" ? value.savedAt.trim() : "";
    const itemCount = typeof value.itemCount === "number" && Number.isInteger(value.itemCount) && value.itemCount >= 0 ? value.itemCount : null;

    if (fileName.length === 0 || serviceName.length === 0 || savedAt.length === 0 || itemCount === null) {
      return null;
    }

    return {
      fileName,
      serviceName,
      savedAt,
      itemCount
    };
  };

  const parsePersistedPreviewItem = (value: unknown): PersistedPreviewItem | null => {
    if (!isObjectRecord(value)) {
      return null;
    }

    const order = typeof value.order === "number" && Number.isInteger(value.order) && value.order >= 0 ? value.order : null;
    const pluginType = typeof value.pluginType === "string" ? value.pluginType.trim() : "";
    const contentId = typeof value.contentId === "string" ? value.contentId.trim() : "";
    const themeId = typeof value.themeId === "string" ? value.themeId.trim() : value.themeId === null ? null : null;
    const title = typeof value.title === "string" && value.title.trim().length > 0 ? value.title.trim() : `${pluginType} • ${contentId}`;
    const warnings = Array.isArray(value.warnings)
      ? value.warnings.filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0).map((entry) => entry.trim())
      : [];

    if (order === null || pluginType.length === 0 || contentId.length === 0) {
      return null;
    }

    return {
      order,
      pluginType,
      contentId,
      themeId,
      title,
      metadata: Object.hasOwn(value, "metadata") ? value.metadata : null,
      warnings,
      hasWarning: value.hasWarning === true || warnings.length > 0
    };
  };

  const parsePersistedServicePreview = (value: unknown): PersistedServicePreview | null => {
    if (!isObjectRecord(value)) {
      return null;
    }

    const fileName = typeof value.fileName === "string" ? value.fileName.trim() : "";
    const serviceName = typeof value.serviceName === "string" ? value.serviceName.trim() : "";
    const savedAt = typeof value.savedAt === "string" ? value.savedAt.trim() : "";
    const itemCount = typeof value.itemCount === "number" && Number.isInteger(value.itemCount) && value.itemCount >= 0 ? value.itemCount : null;
    const warningCount =
      typeof value.warningCount === "number" && Number.isInteger(value.warningCount) && value.warningCount >= 0
        ? value.warningCount
        : 0;

    if (fileName.length === 0 || serviceName.length === 0 || savedAt.length === 0 || itemCount === null || !Array.isArray(value.items)) {
      return null;
    }

    const items = value.items
      .map((item) => parsePersistedPreviewItem(item))
      .filter((item): item is PersistedPreviewItem => item !== null)
      .sort((left, right) => left.order - right.order);

    if (items.length !== value.items.length) {
      return null;
    }

    return {
      fileName,
      serviceName,
      savedAt,
      itemCount,
      warningCount,
      items
    };
  };

  const parseServiceItemRecord = (value: unknown): ServiceItemSummary | null => {
    if (!isObjectRecord(value)) {
      return null;
    }

    const id = typeof value.id === "string" ? value.id.trim() : "";
    const pluginType = typeof value.pluginType === "string" ? value.pluginType.trim() : "";
    const contentId = typeof value.contentId === "string" ? value.contentId.trim() : "";
    const order = typeof value.order === "number" && Number.isInteger(value.order) ? value.order : null;
    const themeId = typeof value.themeId === "string" ? value.themeId.trim() : value.themeId === null ? null : null;

    if (id.length === 0 || pluginType.length === 0 || contentId.length === 0 || order === null) {
      return null;
    }

    return {
      id,
      title: "",
      pluginType,
      contentId,
      order,
      themeId
    };
  };

  const parseErrorMessage = async (response: Response, fallback: string): Promise<string> => {
    const payload = (await readJsonSafely(response)) as { error?: string } | null;

    if (!payload || typeof payload.error !== "string" || payload.error.trim().length === 0) {
      return fallback;
    }

    return payload.error.trim();
  };

  const loadThemeDetailById = async (themeId: string): Promise<ThemeDetail | null> => {
    try {
      const response = await fetch(`${themesEndpoint}/${themeId}`, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to load theme (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = await readJsonSafely(response);
      const parsed = parseThemeDetail(payload);

      if (!parsed) {
        throw new Error("Theme payload was malformed.");
      }

      return parsed;
    } catch (error) {
      themeManagerErrorMessage = error instanceof Error ? error.message : "Could not load theme details.";
      return null;
    }
  };

  const closeThemeEditor = () => {
    if (themeManagerSaving) {
      return;
    }

    themeEditorOpen = false;
    themeEditorMode = "create";
    editingTheme = null;
  };

  const openThemeManager = () => {
    themeManagerOpen = true;
    themeManagerErrorMessage = null;
    void loadThemes();
  };

  const closeThemeManager = () => {
    if (themeManagerSaving || themeManagerLoading) {
      return;
    }

    themeEditorOpen = false;
    themeEditorMode = "create";
    editingTheme = null;
    themeManagerOpen = false;
    themeManagerErrorMessage = null;
  };

  const openCreateThemeEditor = () => {
    themeEditorMode = "create";
    editingTheme = null;
    themeEditorOpen = true;
    themeManagerErrorMessage = null;
  };

  const openEditThemeEditor = async (themeId: string) => {
    if (themeManagerSaving) {
      return;
    }

    themeManagerErrorMessage = null;
    const detail = await loadThemeDetailById(themeId);

    if (!detail) {
      return;
    }

    editingTheme = detail;
    themeEditorMode = "edit";
    themeEditorOpen = true;
  };

  const saveThemeFromEditor = async (payload: ThemeEditorPayload) => {
    if (themeManagerSaving) {
      return;
    }

    themeManagerSaving = true;
    themeManagerErrorMessage = null;

    try {
      const editingThemeId = themeEditorMode === "edit" ? editingTheme?.id ?? null : null;
      const isEditing = editingThemeId !== null;
      const endpoint = isEditing ? `${themesEndpoint}/${editingThemeId}` : themesEndpoint;
      const method = isEditing ? "PUT" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to save theme (${response.status})`);
        throw new Error(errorMessage);
      }

      closeThemeEditor();
      await loadThemes();

      if (currentService) {
        await loadService(currentService.id);
      }

      serviceMessage = isEditing ? "Theme updated." : "Theme created.";
    } catch (error) {
      themeManagerErrorMessage = error instanceof Error ? error.message : "Could not save theme.";
    } finally {
      themeManagerSaving = false;
    }
  };

  const confirmDeleteTheme = async (themeId: string, label: string) => {
    themeManagerDeletingThemeId = themeId;
    themeManagerErrorMessage = null;

    try {
      const response = await fetch(`${themesEndpoint}/${themeId}`, {
        method: "DELETE",
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to delete theme (${response.status})`);
        throw new Error(errorMessage);
      }

      if (themeEditorOpen && editingTheme?.id === themeId) {
        closeThemeEditor();
      }

      await loadThemes();

      if (currentService) {
        await loadService(currentService.id);
      }

      serviceMessage = `Deleted ${label}.`;
    } catch (error) {
      themeManagerErrorMessage = error instanceof Error ? error.message : "Could not delete theme.";
    } finally {
      themeManagerDeletingThemeId = null;
    }
  };

  const deleteTheme = (themeId: string) => {
    if (themeManagerSaving || themeManagerDeletingThemeId) {
      return;
    }

    const existing = themes.find((theme) => theme.id === themeId);
    const label = existing?.name ?? "this theme";

    pendingConfirmationAction = {
      type: "delete-theme",
      themeId,
      title: label
    };
  };

  const fetchLatestServiceSummary = async (): Promise<ServiceSummary | null> => {
    try {
      const latestResponse = await fetch(`${servicesEndpoint}/latest`, {
        headers: {
          accept: "application/json"
        }
      });

      if (latestResponse.ok) {
        const latestPayload = await readJsonSafely(latestResponse);
        const latest = parseServiceSummary(latestPayload);

        if (latest) {
          return latest;
        }
      }

      const listResponse = await fetch(`${servicesEndpoint}?limit=1`, {
        headers: {
          accept: "application/json"
        }
      });

      if (!listResponse.ok) {
        return null;
      }

      const listPayload = (await readJsonSafely(listResponse)) as { services?: unknown[] } | null;

      if (!listPayload || !Array.isArray(listPayload.services)) {
        return null;
      }

      const [first] = listPayload.services;
      return parseServiceSummary(first);
    } catch {
      return null;
    }
  };

  const loadService = async (serviceId: string): Promise<ServiceWithItems> => {
    const response = await fetch(`${servicesEndpoint}/${serviceId}`, {
      headers: {
        accept: "application/json"
      }
    });

    if (!response.ok) {
      const errorMessage = await parseErrorMessage(response, `Failed to load service (${response.status})`);
      throw new Error(errorMessage);
    }

    const payload = await readJsonSafely(response);

    if (!isObjectRecord(payload)) {
      throw new Error("Service loaded, but response payload was malformed.");
    }

    const summary = parseServiceSummary(payload);

    if (!summary) {
      throw new Error("Service loaded, but core service metadata was malformed.");
    }

    const rawItems = Array.isArray(payload.items) ? payload.items : [];
    const parsedItems = rawItems
      .map((item) => parseServiceItemRecord(item))
      .filter((item): item is ServiceItemSummary => item !== null)
      .sort((left, right) => left.order - right.order)
      .map((item) => mapServiceItem(item));

    currentService = summary;
    serviceItems = parsedItems;

    if (serviceItems.length === 0) {
      selectedServiceItemId = null;
    } else if (!selectedServiceItemId || !serviceItems.some((item) => item.id === selectedServiceItemId)) {
      selectedServiceItemId = serviceItems[0]?.id ?? null;
    }

    return {
      ...summary,
      items: parsedItems
    };
  };

  const createService = async (): Promise<ServiceSummary | null> => {
    if (isCreatingService) {
      return currentService;
    }

    isCreatingService = true;

    try {
      const serviceName = `Service ${new Date().toLocaleDateString()}`;

      let response: Response;

      try {
        response = await fetch(servicesEndpoint, {
          method: "POST",
          headers: {
            accept: "application/json",
            "content-type": "application/json"
          },
          body: JSON.stringify({
            name: serviceName
          })
        });
      } catch {
        serviceMessage = "Could not reach the server to create a service. Check your connection and try again.";
        return null;
      }

      if (!response.ok) {
        serviceMessage = await parseErrorMessage(response, `Could not create a service (${response.status}).`);
        return null;
      }

      const createdPayload = await readJsonSafely(response);
      const created = parseServiceSummary(createdPayload) ?? parseServiceSummaryFromHeaders(response);
      const resolvedCreated = created ?? (await fetchLatestServiceSummary());

      if (!resolvedCreated) {
        serviceMessage = "Service was created, but loading it failed. Please refresh and try again.";
        return null;
      }

      try {
        await loadService(resolvedCreated.id);
        serviceMessage = `Created ${resolvedCreated.name}.`;
        return resolvedCreated;
      } catch {
        currentService = resolvedCreated;
        serviceItems = [];
        selectedServiceItemId = null;
        serviceMessage = `Created ${resolvedCreated.name}, but loading its items failed. Try reloading the service.`;
        return resolvedCreated;
      }
    } catch (error) {
      serviceMessage =
        error instanceof Error
          ? `Could not create a service. ${error.message}`
          : "Could not create a service. Please try again.";
      return null;
    } finally {
      isCreatingService = false;
    }
  };

  const formatSavedAt = (iso: string): string => {
    const parsed = new Date(iso);

    if (Number.isNaN(parsed.getTime())) {
      return iso;
    }

    return parsed.toLocaleString();
  };

  const registerPreviewTitles = (preview: PersistedServicePreview) => {
    const nextTitles = { ...contentTitleById };

    preview.items.forEach((item) => {
      const contentKey =
        item.pluginType === customSlidesPluginId
          ? `${customSlidesPluginId}:${item.contentId}`
          : item.pluginType === songsPluginId
            ? `${songsPluginId}:${item.contentId}`
            : item.pluginType === imagesPluginId
              ? `${imagesPluginId}:${item.contentId}`
              : item.pluginType === mediaPluginId
                ? `${mediaPluginId}:${item.contentId}`
                : item.contentId;

      nextTitles[contentKey] = item.title;
    });

    contentTitleById = nextTitles;
  };

  const refreshSavedServices = async (): Promise<SavedServiceSummary[]> => {
    savedServicesLoading = true;

    try {
      const response = await fetch(`${servicesEndpoint}/saved`, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to load saved services (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = (await readJsonSafely(response)) as { files?: unknown[] } | null;
      const parsed = Array.isArray(payload?.files)
        ? payload.files.map((entry) => parseSavedServiceSummary(entry)).filter((entry): entry is SavedServiceSummary => entry !== null)
        : [];

      savedServices = parsed;

      if (selectedSavedFileName && !parsed.some((entry) => entry.fileName === selectedSavedFileName)) {
        selectedSavedFileName = null;
      }

      return parsed;
    } finally {
      savedServicesLoading = false;
    }
  };

  const previewSavedService = async (fileName: string): Promise<PersistedServicePreview | null> => {
    const response = await fetch(`${servicesEndpoint}/load`, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json"
      },
      body: JSON.stringify({
        fileName,
        dryRun: true
      })
    });

    if (!response.ok) {
      const errorMessage = await parseErrorMessage(response, `Failed to preview saved service (${response.status})`);
      throw new Error(errorMessage);
    }

    const payload = (await readJsonSafely(response)) as { preview?: unknown } | null;
    const parsed = parsePersistedServicePreview(payload?.preview);

    if (!parsed) {
      throw new Error("Saved service preview was malformed.");
    }

    return parsed;
  };

  const saveCurrentService = async () => {
    if (serviceSaving) {
      return;
    }

    if (!currentService) {
      serviceMessage = "Create a service before saving.";
      return;
    }

    serviceSaving = true;
    serviceMessage = null;
    saveConfirmationMessage = null;

    try {
      const response = await fetch(`${servicesEndpoint}/${currentService.id}/save`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({})
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to save service (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = (await readJsonSafely(response)) as { fileName?: unknown; warningCount?: unknown } | null;
      const savedFileName = typeof payload?.fileName === "string" ? payload.fileName : null;
      const warningCount = typeof payload?.warningCount === "number" ? payload.warningCount : 0;

      saveConfirmationMessage = savedFileName
        ? `Saved ${currentService.name} to ${savedFileName}${warningCount > 0 ? ` (${warningCount} warning${warningCount === 1 ? "" : "s"})` : ""}.`
        : `Saved ${currentService.name}.`;

      await refreshSavedServices();
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not save this service.";
    } finally {
      serviceSaving = false;
    }
  };

  const openLoadDialog = async () => {
    loadDialogOpen = true;
    serviceMessage = null;
    loadConfirmationMessage = null;

    try {
      const files = await refreshSavedServices();

      if (files.length === 0) {
        loadPreview = null;
        selectedSavedFileName = null;
        return;
      }

      const defaultFileName =
        selectedSavedFileName && files.some((file) => file.fileName === selectedSavedFileName)
          ? selectedSavedFileName
          : files[0]?.fileName ?? null;

      selectedSavedFileName = defaultFileName;

      if (!defaultFileName) {
        loadPreview = null;
        return;
      }

      const preview = await previewSavedService(defaultFileName);
      loadPreview = preview;

      if (preview) {
        registerPreviewTitles(preview);
      }
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not load saved services.";
      loadPreview = null;
    }
  };

  const closeLoadDialog = () => {
    if (serviceLoading) {
      return;
    }

    loadDialogOpen = false;
    selectedSavedFileName = null;
    loadPreview = null;
  };

  const handleSavedFileSelection = async (fileName: string) => {
    selectedSavedFileName = fileName;
    loadConfirmationMessage = null;

    try {
      const preview = await previewSavedService(fileName);
      loadPreview = preview;

      if (preview) {
        registerPreviewTitles(preview);
      }
    } catch (error) {
      loadPreview = null;
      serviceMessage = error instanceof Error ? error.message : "Could not preview this saved service.";
    }
  };

  const confirmLoadService = async () => {
    if (serviceLoading) {
      return;
    }

    if (!selectedSavedFileName) {
      serviceMessage = "Choose a saved service to load.";
      return;
    }

    serviceLoading = true;
    serviceMessage = null;

    try {
      const response = await fetch(`${servicesEndpoint}/load`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          fileName: selectedSavedFileName
        })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to load service (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = (await readJsonSafely(response)) as { preview?: unknown; service?: unknown } | null;
      const preview = parsePersistedServicePreview(payload?.preview);
      const serviceSummary = parseServiceSummary(payload?.service ?? null);

      if (!preview || !serviceSummary) {
        throw new Error("Saved service response was malformed.");
      }

      registerPreviewTitles(preview);
      await loadService(serviceSummary.id);

      loadConfirmationMessage = `Loaded ${serviceSummary.name}${preview.warningCount > 0 ? ` with ${preview.warningCount} warning${preview.warningCount === 1 ? "" : "s"}` : ""}.`;
      loadDialogOpen = false;
      selectedSavedFileName = null;
      loadPreview = null;
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not load the selected service.";
    } finally {
      serviceLoading = false;
    }
  };

  const handleGlobalKeydown = (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      void saveCurrentService();
    }
  };

  const ensureService = async (): Promise<ServiceSummary | null> => {
    if (currentService) {
      return currentService;
    }

    const created = await createService();

    if (currentService) {
      return currentService;
    }

    return created;
  };

  const addItemToService = async (input: AddToServiceInput) => {
    if (isTempLibraryId(input.contentId)) {
      serviceMessage = "Please wait for upload to finish before adding this item to the service.";
      return;
    }

    const ensuredService = await ensureService();

    if (!ensuredService) {
      serviceMessage = "Create a service first to add items.";
      return;
    }

    addingContentId = input.contentId;
    serviceMessage = null;

    try {
      const response = await fetch(`${servicesEndpoint}/${ensuredService.id}/items`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          pluginType: input.pluginType,
          contentId: input.contentId
        })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to add service item (${response.status})`);
        throw new Error(errorMessage);
      }

      const contentKey =
        input.pluginType === customSlidesPluginId
          ? `${customSlidesPluginId}:${input.contentId}`
          : input.pluginType === songsPluginId
            ? `${songsPluginId}:${input.contentId}`
            : input.pluginType === imagesPluginId
              ? `${imagesPluginId}:${input.contentId}`
              : input.pluginType === mediaPluginId
                ? `${mediaPluginId}:${input.contentId}`
                : input.contentId;

      contentTitleById = {
        ...contentTitleById,
        [contentKey]: input.title
      };

      await loadService(ensuredService.id);
      serviceMessage = `Added ${input.title} to service.`;
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not add this item to the service.";
    } finally {
      addingContentId = null;
    }
  };

  const moveServiceItem = async (itemId: string, direction: "up" | "down") => {
    if (!currentService) {
      return;
    }

    const currentIndex = serviceItems.findIndex((item) => item.id === itemId);

    if (currentIndex < 0) {
      return;
    }

    const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;

    if (targetIndex < 0 || targetIndex >= serviceItems.length) {
      return;
    }

    const nextOrder = [...serviceItems];
    const [moved] = nextOrder.splice(currentIndex, 1);

    if (!moved) {
      return;
    }

    nextOrder.splice(targetIndex, 0, moved);

    try {
      const response = await fetch(`${servicesEndpoint}/${currentService.id}/items/reorder`, {
        method: "PUT",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          itemIds: nextOrder.map((item) => item.id)
        })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to reorder items (${response.status})`);
        throw new Error(errorMessage);
      }

      await loadService(currentService.id);
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not reorder service items.";
    }
  };

  const updateServiceItemTheme = async (itemId: string, themeId: string | null) => {
    if (!currentService) {
      return;
    }

    themeUpdatingItemId = itemId;

    try {
      const response = await fetch(`${servicesEndpoint}/${currentService.id}/items/${itemId}/theme`, {
        method: "PUT",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          themeId
        })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to update theme (${response.status})`);
        throw new Error(errorMessage);
      }

      await loadService(currentService.id);
      serviceMessage = "Updated theme assignment.";
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not update theme assignment.";
    } finally {
      themeUpdatingItemId = null;
    }
  };

  const createServiceItemsSnapshot = (): ServiceItemsSnapshot => ({
    items: serviceItems.map((item) => ({ ...item })),
    selectedItemId: selectedServiceItemId
  });

  const applyServiceItemsSnapshot = (snapshot: ServiceItemsSnapshot) => {
    serviceItems = snapshot.items;

    if (snapshot.selectedItemId && snapshot.items.some((item) => item.id === snapshot.selectedItemId)) {
      selectedServiceItemId = snapshot.selectedItemId;
      return;
    }

    selectedServiceItemId = snapshot.items[0]?.id ?? null;
  };

  const removeServiceItem = (itemId: string) => {
    if (removingServiceItemId) {
      return;
    }

    const item = serviceItems.find((candidate) => candidate.id === itemId);

    if (!item) {
      return;
    }

    pendingConfirmationAction = {
      type: "remove-service-item",
      itemId,
      title: item.title
    };
  };

  const confirmRemoveServiceItem = async (itemId: string, title: string) => {
    const activeServiceId = currentService?.id;

    if (!activeServiceId) {
      return;
    }

    removingServiceItemId = itemId;
    const previousSnapshot = createServiceItemsSnapshot();

    serviceItems = previousSnapshot.items.filter((item) => item.id !== itemId);

    if (selectedServiceItemId === itemId) {
      selectedServiceItemId = serviceItems[0]?.id ?? null;
    }

    try {
      const response = await fetch(`${servicesEndpoint}/${activeServiceId}/items/${itemId}`, {
        method: "DELETE",
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to remove service item (${response.status})`);
        throw new Error(errorMessage);
      }

      await loadService(activeServiceId);
      serviceMessage = `Removed ${title}.`;
    } catch (error) {
      applyServiceItemsSnapshot(previousSnapshot);
      serviceMessage = error instanceof Error ? error.message : "Could not remove this service item.";
    } finally {
      removingServiceItemId = null;
    }
  };

  const callLiveAction = async (
    path: string,
    payload?: Record<string, unknown>
  ): Promise<ControlLiveState | null> => {
    const response = await fetch(`${liveEndpoint}${path}`, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json"
      },
      body: payload ? JSON.stringify(payload) : undefined
    });

    if (!response.ok) {
      let errorMessage = `Live API request failed (${response.status})`;

      try {
        const errorPayload = (await response.json()) as { error?: string };

        if (typeof errorPayload.error === "string" && errorPayload.error.trim().length > 0) {
          errorMessage = errorPayload.error;
        }
      } catch {
        // Ignore malformed error payloads.
      }

      throw new Error(errorMessage);
    }

    const raw = (await response.json()) as unknown;
    const parsed = parseIncomingState(raw);

    if (parsed) {
      liveState = parsed;
    }

    return parsed;
  };

  const goLiveWithItem = async (itemId: string) => {
    if (!currentService) {
      serviceMessage = "Create a service first before going live.";
      return;
    }

    try {
      await callLiveAction("/go", {
        serviceId: currentService.id,
        itemId
      });

      serviceMessage = "Live output updated.";
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not go live.";
    }
  };

  const jumpToLiveItem = async (itemId: string) => {
    if (!currentService) {
      return;
    }

    try {
      await callLiveAction("/goto", {
        serviceId: currentService.id,
        itemId
      });
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not switch live item.";
    }
  };

  const handleSelectServiceItem = (itemId: string) => {
    selectedServiceItemId = itemId;

    if (liveState.state === "live") {
      void jumpToLiveItem(itemId);
    }
  };

  const handleGoLive = () => {
    if (!currentService || serviceItems.length === 0) {
      serviceMessage = "Add items to your service before going live.";
      return;
    }

    const targetItemId = selectedServiceItemId ?? serviceItems[0]?.id;

    if (!targetItemId) {
      serviceMessage = "Select a service item before going live.";
      return;
    }

    void goLiveWithItem(targetItemId);
  };

  const handlePrevious = () => {
    if (!liveState.isLive && liveState.state !== "live") {
      serviceMessage = "Go live before using navigation controls.";
      return;
    }

    void callLiveAction("/prev").catch((error) => {
      serviceMessage = error instanceof Error ? error.message : "Could not move to previous slide.";
    });
  };

  const handleNext = () => {
    if (!liveState.isLive && liveState.state !== "live") {
      serviceMessage = "Go live before using navigation controls.";
      return;
    }

    void callLiveAction("/next").catch((error) => {
      serviceMessage = error instanceof Error ? error.message : "Could not move to next slide.";
    });
  };

  const handleBlank = () => {
    if (!liveState.isLive && liveState.state !== "live") {
      serviceMessage = "Go live before toggling blank mode.";
      return;
    }

    void callLiveAction("/blank").catch((error) => {
      serviceMessage = error instanceof Error ? error.message : "Could not toggle blank output.";
    });
  };

  const callMediaPlaybackAction = async (
    action: "play" | "pause" | "stop",
    mediaId: string | null
  ): Promise<void> => {
    mediaPlaybackUpdating = true;

    try {
      const normalizedMediaId = normalizeMediaId(mediaId);

      const response = await fetch(`${liveEndpoint}/media/${action}`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify(normalizedMediaId ? { mediaId: normalizedMediaId } : {})
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to ${action} media (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = (await readJsonSafely(response)) as {
        state?: unknown;
      } | null;

      if (payload?.state) {
        const parsed = parseIncomingState(payload.state);

        if (parsed) {
          liveState = parsed;
        }
      }

      const message =
        action === "play"
          ? "Media playback started."
          : action === "pause"
            ? "Media playback paused."
            : "Media playback stopped.";

      serviceMessage = message;
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : `Could not ${action} media playback.`;
    } finally {
      mediaPlaybackUpdating = false;
    }
  };

  const handleMediaPlay = () => {
    if (!liveState.isLive && liveState.state !== "live") {
      serviceMessage = "Go live with a media item before pressing play.";
      return;
    }

    if (liveState.slide?.pluginType !== mediaPluginId) {
      serviceMessage = "Play controls are only available when media is live.";
      return;
    }

    const mediaId =
      normalizeMediaId(typeof liveState.slide.contentId === "string" ? liveState.slide.contentId : null) ??
      normalizeMediaId(liveState.mediaPlaybackState?.mediaId ?? null);

    if (!mediaId) {
      serviceMessage = "No media item selected for playback.";
      return;
    }

    void callMediaPlaybackAction("play", mediaId);
  };

  const handleMediaPause = () => {
    if (!liveState.isLive && liveState.state !== "live") {
      serviceMessage = "Go live with a media item before pressing pause.";
      return;
    }

    if (liveState.slide?.pluginType !== mediaPluginId) {
      serviceMessage = "Pause controls are only available when media is live.";
      return;
    }

    const mediaId =
      normalizeMediaId(liveState.mediaPlaybackState?.mediaId ?? null) ??
      normalizeMediaId(typeof liveState.slide?.contentId === "string" ? liveState.slide.contentId : null);

    if (!mediaId) {
      serviceMessage = "No media item selected for playback.";
      return;
    }

    void callMediaPlaybackAction("pause", mediaId);
  };

  const handleMediaStop = () => {
    if (!liveState.isLive && liveState.state !== "live") {
      serviceMessage = "Go live with a media item before pressing stop.";
      return;
    }

    if (liveState.slide?.pluginType !== mediaPluginId) {
      serviceMessage = "Stop controls are only available when media is live.";
      return;
    }

    void callMediaPlaybackAction("stop", null);
  };

  const handleTransitionChange = async (transitionType: TransitionType) => {
    if (transitionUpdating) {
      return;
    }

    transitionUpdating = true;

    try {
      const response = await fetch(transitionSettingsEndpoint, {
        method: "PUT",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({ transitionType })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to update transition (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = (await readJsonSafely(response)) as {
        transitionType?: unknown;
        transitionDurationMs?: unknown;
      } | null;

      if (
        payload?.transitionType === TransitionType.Cut ||
        payload?.transitionType === TransitionType.Fade ||
        payload?.transitionType === TransitionType.SlideLeft ||
        payload?.transitionType === TransitionType.SlideRight
      ) {
        liveState = {
          ...liveState,
          transitionType: payload.transitionType,
          transitionDurationMs:
            typeof payload.transitionDurationMs === "number" && Number.isInteger(payload.transitionDurationMs)
              ? payload.transitionDurationMs
              : liveState.transitionDurationMs
        };
      }

      serviceMessage = `Transition set to ${transitionType}.`;
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not update transition.";
    } finally {
      transitionUpdating = false;
    }
  };

  const openCreateCustomSlidesEditor = () => {
    customSlidesEditorOpen = true;
    customSlidesEditorMode = "create";
    customSlidesEditingSetId = null;
    customSlidesEditorTitle = "";
    customSlidesEditorSlides = [createEditorSlide("")];
    customSlidesSaving = false;
  };

  const openEditCustomSlidesEditor = async (item: LibraryItemSummary) => {
    try {
      customSlidesSaving = false;

      const response = await fetch(`${customSlidesEndpoint}/${item.id}`, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load custom slides (${response.status})`);
      }

      const payload = (await response.json()) as {
        id: string;
        title: string;
        slides: Array<{ text: string }>;
      };

      customSlidesEditorOpen = true;
      customSlidesEditorMode = "edit";
      customSlidesEditingSetId = payload.id;
      customSlidesEditorTitle = payload.title;
      customSlidesEditorSlides = payload.slides.map((slide) => createEditorSlide(slide.text));

      if (customSlidesEditorSlides.length === 0) {
        customSlidesEditorSlides = [createEditorSlide("")];
      }
    } catch {
      serviceMessage = "Could not load this custom slide set.";
    }
  };

  const closeCustomSlidesEditor = () => {
    customSlidesEditorOpen = false;
    customSlidesSaving = false;
  };

  const updateEditorSlideText = (slideId: string, value: string) => {
    customSlidesEditorSlides = customSlidesEditorSlides.map((slide) =>
      slide.id === slideId
        ? {
            ...slide,
            text: value
          }
        : slide
    );
  };

  const moveEditorSlide = (slideId: string, direction: "up" | "down") => {
    const index = customSlidesEditorSlides.findIndex((slide) => slide.id === slideId);

    if (index < 0) {
      return;
    }

    const target = direction === "up" ? index - 1 : index + 1;

    if (target < 0 || target >= customSlidesEditorSlides.length) {
      return;
    }

    const next = [...customSlidesEditorSlides];
    const [moved] = next.splice(index, 1);

    if (!moved) {
      return;
    }

    next.splice(target, 0, moved);
    customSlidesEditorSlides = next;
  };

  const removeEditorSlide = (slideId: string) => {
    const next = customSlidesEditorSlides.filter((slide) => slide.id !== slideId);
    customSlidesEditorSlides = next.length > 0 ? next : [createEditorSlide("")];
  };

  const saveCustomSlidesEditor = async () => {
    if (customSlidesSaving) {
      return;
    }

    const title = customSlidesEditorTitle.trim();
    const slides = customSlidesEditorSlides
      .map((slide) => ({
        text: slide.text.trim()
      }))
      .filter((slide) => slide.text.length > 0);

    if (title.length === 0 || slides.length === 0) {
      serviceMessage = "Title and at least one slide are required.";
      return;
    }

    customSlidesSaving = true;

    try {
      const endpoint =
        customSlidesEditorMode === "edit" && customSlidesEditingSetId
          ? `${customSlidesEndpoint}/${customSlidesEditingSetId}`
          : customSlidesEndpoint;
      const method = customSlidesEditorMode === "edit" ? "PUT" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          title,
          slides
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to save custom slides (${response.status})`);
      }

      await loadCustomSlidesLibrary();
      serviceMessage = customSlidesEditorMode === "edit" ? "Custom slide set updated." : "Custom slide set created.";
      closeCustomSlidesEditor();
    } catch {
      serviceMessage = "Could not save custom slide set.";
      customSlidesSaving = false;
    }
  };

  const confirmDeleteCustomSlidesSet = async (item: LibraryItemSummary) => {
    deletingCustomSlidesId = item.id;
    const previousCustomSlidesItems = removeCustomSlidesLibraryItem(item.id);

    try {
      const response = await fetch(`${customSlidesEndpoint}/${item.id}`, {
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

      if (refreshResult.items.some((libraryItem: LibraryItemSummary) => libraryItem.id === item.id)) {
        applyCustomSlidesLibraryItems(previousCustomSlidesItems);
        serviceMessage = `Delete completed, but ${item.title} is still visible. Please retry or reload.`;
        return;
      }

      serviceMessage = `Deleted ${item.title}.`;
    } catch {
      applyCustomSlidesLibraryItems(previousCustomSlidesItems);
      serviceMessage = "Could not delete this custom slide set.";
    } finally {
      deletingCustomSlidesId = null;
    }
  };

  const deleteCustomSlidesSet = (item: LibraryItemSummary) => {
    if (deletingCustomSlidesId) {
      return;
    }

    pendingConfirmationAction = {
      type: "delete-custom-slides",
      item
    };
  };

  const defaultLabelForSongSection = (sectionType: SongSectionType, index: number): string => {
    return `${formatSectionTypeLabel(sectionType)} ${index + 1}`;
  };

  const openCreateSongsEditor = () => {
    songsEditorOpen = true;
    songsEditorMode = "create";
    songsEditingId = null;
    songsEditorTitle = "";
    songsEditorAuthor = "";
    songsEditorKey = "";
    songsEditorCopyright = "";
    songsEditorSections = [createSongEditorSection("verse", { label: "Verse 1" })];
    songsSaving = false;
  };

  const openEditSongsEditor = async (item: LibraryItemSummary) => {
    try {
      songsSaving = false;

      const response = await fetch(`${songsEndpoint}/${item.id}`, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load song (${response.status})`);
      }

      const payload = (await response.json()) as SongApiRecord;

      songsEditorOpen = true;
      songsEditorMode = "edit";
      songsEditingId = payload.id;
      songsEditorTitle = payload.title;
      songsEditorAuthor = payload.author ?? "";
      songsEditorKey = payload.key ?? "";
      songsEditorCopyright = payload.copyright ?? "";
      songsEditorSections = (payload.sections ?? [])
        .slice()
        .sort((left, right) => left.order - right.order)
        .map((section, index) =>
          createSongEditorSection(section.type, {
            id: generateUUID(),
            label: section.label ?? defaultLabelForSongSection(section.type, index),
            lyrics: section.lyrics ?? ""
          })
        );

      if (songsEditorSections.length === 0) {
        songsEditorSections = [createSongEditorSection("verse", { label: "Verse 1" })];
      }
    } catch {
      serviceMessage = "Could not load this song.";
    }
  };

  const closeSongsEditor = () => {
    songsEditorOpen = false;
    songsSaving = false;
  };

  const updateSongEditorSectionType = (sectionId: string, value: SongSectionType) => {
    songsEditorSections = songsEditorSections.map((section, index) => {
      if (section.id !== sectionId) {
        return section;
      }

      const nextLabel = section.label.trim().length > 0 ? section.label : defaultLabelForSongSection(value, index);

      return {
        ...section,
        type: value,
        label: nextLabel
      };
    });
  };

  const updateSongEditorSectionLabel = (sectionId: string, value: string) => {
    songsEditorSections = songsEditorSections.map((section) =>
      section.id === sectionId
        ? {
            ...section,
            label: value
          }
        : section
    );
  };

  const updateSongEditorSectionLyrics = (sectionId: string, value: string) => {
    songsEditorSections = songsEditorSections.map((section) =>
      section.id === sectionId
        ? {
            ...section,
            lyrics: value
          }
        : section
    );
  };

  const moveSongEditorSection = (sectionId: string, direction: "up" | "down") => {
    const index = songsEditorSections.findIndex((section) => section.id === sectionId);

    if (index < 0) {
      return;
    }

    const target = direction === "up" ? index - 1 : index + 1;

    if (target < 0 || target >= songsEditorSections.length) {
      return;
    }

    const next = [...songsEditorSections];
    const [moved] = next.splice(index, 1);

    if (!moved) {
      return;
    }

    next.splice(target, 0, moved);
    songsEditorSections = next;
  };

  const removeSongEditorSection = (sectionId: string) => {
    const next = songsEditorSections.filter((section) => section.id !== sectionId);
    songsEditorSections = next.length > 0 ? next : [createSongEditorSection("verse", { label: "Verse 1" })];
  };

  const saveSongsEditor = async () => {
    if (songsSaving) {
      return;
    }

    const title = songsEditorTitle.trim();
    const author = songsEditorAuthor.trim();
    const songKey = songsEditorKey.trim();
    const copyright = songsEditorCopyright.trim();
    const sections = songsEditorSections
      .map((section, index) => ({
        type: section.type,
        label: section.label.trim().length > 0 ? section.label.trim() : defaultLabelForSongSection(section.type, index),
        lyrics: section.lyrics.trim(),
        order: index
      }))
      .filter((section) => section.lyrics.length > 0);

    if (title.length === 0 || sections.length === 0) {
      serviceMessage = "Song title and at least one section with lyrics are required.";
      return;
    }

    songsSaving = true;

    try {
      const endpoint = songsEditorMode === "edit" && songsEditingId ? `${songsEndpoint}/${songsEditingId}` : songsEndpoint;
      const method = songsEditorMode === "edit" ? "PUT" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          title,
          ...(author.length > 0 ? { author } : { author: null }),
          ...(songKey.length > 0 ? { key: songKey } : { key: null }),
          ...(copyright.length > 0 ? { copyright } : { copyright: null }),
          sections
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to save song (${response.status})`);
      }

      await loadSongsLibrary();
      serviceMessage = songsEditorMode === "edit" ? "Song updated." : "Song created.";
      closeSongsEditor();
    } catch {
      serviceMessage = "Could not save song.";
      songsSaving = false;
    }
  };

  const confirmDeleteSong = async (item: LibraryItemSummary) => {
    deletingSongId = item.id;
    const previousSongItems = removeSongLibraryItem(item.id);

    try {
      const response = await fetch(`${songsEndpoint}/${item.id}`, {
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

      if (refreshResult.items.some((libraryItem: LibraryItemSummary) => libraryItem.id === item.id)) {
        applySongsLibraryItems(previousSongItems);
        serviceMessage = `Delete completed, but ${item.title} is still visible. Please retry or reload.`;
        return;
      }

      serviceMessage = `Deleted ${item.title}.`;
    } catch {
      applySongsLibraryItems(previousSongItems);
      serviceMessage = "Could not delete this song.";
    } finally {
      deletingSongId = null;
    }
  };

  const toDataUrl = async (file: File): Promise<string> => {
    const dataUrl = await new Promise<string>((resolve, reject) => {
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

    return dataUrl;
  };

  const uploadImage = async () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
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

    const selected = input.files?.[0];

    if (!selected) {
      return;
    }

    addingContentId = "images:upload";
    serviceMessage = null;

    const optimisticId = `temp-image:${generateUUID()}`;
    const optimisticUrl = await toDataUrl(selected).catch(() => "");
    const optimisticTimestamp = new Date().toISOString();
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

      const response = await fetch(`${imagesEndpoint}/upload`, {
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
        serviceMessage = `Uploaded ${selected.name}, but image refresh failed after retry. The temporary entry was removed; please refresh and retry.`;
        return;
      }

      serviceMessage = `Uploaded ${selected.name}.`;
    } catch (error) {
      const rollbackItems = (libraryItemsByPlugin[imagesPluginId] ?? []).filter((item) => item.id !== optimisticId && (!uploadedImage || item.id !== uploadedImage.id));
      applyImagesLibraryItems(rollbackItems, imageGroupOptions);
      serviceMessage = error instanceof Error ? error.message : "Could not upload image.";
    } finally {
      addingContentId = null;
    }
  };

  const createImageGroup = async () => {
    if (creatingImageGroup) {
      return;
    }

    const proposed = window.prompt("Name for image group", "");
    const name = proposed?.trim() ?? "";

    if (name.length === 0) {
      return;
    }

    creatingImageGroup = true;

    try {
      const response = await fetch(`${imagesEndpoint}/groups`, {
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

      serviceMessage = `Created image group ${name}.`;
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not create image group.";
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
      const response = await fetch(`${imagesEndpoint}/${imageId}/group`, {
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

      serviceMessage = "Updated image group assignment.";
    } catch (error) {
      applyImagesLibraryItems(existingItems, imageGroupOptions);
      serviceMessage = error instanceof Error ? error.message : "Could not update image group assignment.";
    } finally {
      assigningImageId = null;
    }
  };

  const confirmDeleteImage = async (item: LibraryItemSummary) => {
    deletingImageId = item.id;
    const previousItems = removeImageLibraryItem(item.id);

    try {
      const response = await fetch(`${imagesEndpoint}/${item.id}`, {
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

      if (refreshResult.items.some((libraryItem: LibraryItemSummary) => libraryItem.id === item.id)) {
        applyImagesLibraryItems(previousItems, imageGroupOptions);
        serviceMessage = `Delete completed, but ${item.title} is still visible. Please retry or reload.`;
        return;
      }

      serviceMessage = `Deleted ${item.title}.`;
    } catch (error) {
      applyImagesLibraryItems(previousItems, imageGroupOptions);
      serviceMessage = error instanceof Error ? error.message : "Could not delete this image.";
    } finally {
      deletingImageId = null;
    }
  };

  const confirmDeleteMedia = async (item: LibraryItemSummary) => {
    deletingMediaId = item.id;
    const previousItems = removeMediaLibraryItem(item.id);

    try {
      const response = await fetch(`${mediaEndpoint}/${item.id}`, {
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

      if (refreshResult.items.some((libraryItem: LibraryItemSummary) => libraryItem.id === item.id)) {
        applyMediaLibraryItems(previousItems);
        serviceMessage = `Delete completed, but ${item.title} is still visible. Please retry or reload.`;
        return;
      }

      serviceMessage = `Deleted ${item.title}.`;
    } catch (error) {
      applyMediaLibraryItems(previousItems);
      serviceMessage = error instanceof Error ? error.message : "Could not delete this media item.";
    } finally {
      deletingMediaId = null;
    }
  };

  const uploadMedia = async () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "video/*,audio/*";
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

    const selected = input.files?.[0];

    if (!selected) {
      return;
    }

    addingContentId = "media:upload";
    serviceMessage = null;

    const optimisticId = `temp-media:${generateUUID()}`;
    const optimisticTimestamp = new Date().toISOString();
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

      const response = await fetch(`${mediaEndpoint}/upload`, {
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

      serviceMessage = `Uploaded ${selected.name}.`;
    } catch (error) {
      applyMediaLibraryItems(existing);
      serviceMessage = error instanceof Error ? error.message : "Could not upload media.";
    } finally {
      addingContentId = null;
    }
  };

  const openCreateManagedLibraryItem = () => {
    if (selectedPluginId === songsPluginId) {
      openCreateSongsEditor();
      return;
    }

    if (selectedPluginId === imagesPluginId) {
      void uploadImage();
      return;
    }

    if (selectedPluginId === mediaPluginId) {
      void uploadMedia();
      return;
    }

    openCreateCustomSlidesEditor();
  };

  const openEditManagedLibraryItem = (item: LibraryItemSummary) => {
    if (item.pluginType === songsPluginId) {
      void openEditSongsEditor(item);
      return;
    }

    if (item.pluginType === imagesPluginId || item.pluginType === mediaPluginId) {
      return;
    }

    void openEditCustomSlidesEditor(item);
  };

  const deleteManagedLibraryItem = (item: LibraryItemSummary) => {
    if (item.pluginType === songsPluginId) {
      deleteSong(item);
      return;
    }

    if (item.pluginType === imagesPluginId) {
      deleteImage(item);
      return;
    }

    if (item.pluginType === mediaPluginId) {
      deleteMedia(item);
      return;
    }

    deleteCustomSlidesSet(item);
  };

  const deleteSong = (item: LibraryItemSummary) => {
    if (deletingSongId) {
      return;
    }

    pendingConfirmationAction = {
      type: "delete-song",
      item
    };
  };

  const deleteImage = (item: LibraryItemSummary) => {
    if (deletingImageId) {
      return;
    }

    pendingConfirmationAction = {
      type: "delete-image",
      item
    };
  };

  const deleteMedia = (item: LibraryItemSummary) => {
    if (deletingMediaId) {
      return;
    }

    pendingConfirmationAction = {
      type: "delete-media",
      item
    };
  };

  const handleSongSearchQueryChange = (query: string) => {
    songsSearchQuery = query;

    void loadSongsLibrary({
      query
    });
  };

  const dismissPendingConfirmation = () => {
    pendingConfirmationAction = null;
  };

  const confirmPendingAction = async () => {
    const pendingAction = pendingConfirmationAction;

    if (!pendingAction) {
      return;
    }

    pendingConfirmationAction = null;

    if (pendingAction.type === "remove-service-item") {
      await confirmRemoveServiceItem(pendingAction.itemId, pendingAction.title);
      return;
    }

    if (pendingAction.type === "delete-custom-slides") {
      await confirmDeleteCustomSlidesSet(pendingAction.item);
      return;
    }

    if (pendingAction.type === "delete-song") {
      await confirmDeleteSong(pendingAction.item);
      return;
    }

    if (pendingAction.type === "delete-image") {
      await confirmDeleteImage(pendingAction.item);
      return;
    }

    if (pendingAction.type === "delete-media") {
      await confirmDeleteMedia(pendingAction.item);
      return;
    }

    await confirmDeleteTheme(pendingAction.themeId, pendingAction.title);
  };

  const loadViewTemplates = async (): Promise<void> => {
    try {
      const response = await fetch(viewTemplatesEndpoint, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        viewTemplates = defaultViewTemplates;
        return;
      }

      const payload = (await readJsonSafely(response)) as { templates?: unknown[] } | null;
      const parsed = Array.isArray(payload?.templates)
        ? payload.templates
            .map((entry) => parseViewTemplateOption(entry))
            .filter((entry): entry is ViewTemplateOption => entry !== null)
        : [];

      viewTemplates = parsed.length > 0 ? parsed : defaultViewTemplates;
    } catch {
      viewTemplates = defaultViewTemplates;
    }
  };

  const loadScreens = async (options: { surfaceErrors?: boolean } = {}): Promise<boolean> => {
    const { surfaceErrors = false } = options;

    try {
      const response = await fetch(screensEndpoint, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load screens (${response.status})`);
      }

      const payload = (await readJsonSafely(response)) as { screens?: unknown[] } | null;
      const parsedScreens = Array.isArray(payload?.screens)
        ? payload.screens.map((entry) => parseScreenSummary(entry)).filter((entry): entry is ScreenSummary => entry !== null)
        : [];

      screens = sortScreens(parsedScreens);
      return true;
    } catch (error) {
      if (surfaceErrors) {
        serviceMessage = error instanceof Error ? error.message : "Could not load screens.";
      }

      return false;
    }
  };

  const updateScreenTemplate = async (screenId: string, templateId: string) => {
    if (updatingScreenTemplateId) {
      return;
    }

    const previousScreens = screens;
    updatingScreenTemplateId = screenId;

    screens = sortScreens(
      screens.map((screen) =>
        screen.screenId === screenId
          ? {
              ...screen,
              assignedTemplate: templateId
            }
          : screen
      )
    );

    try {
      const response = await fetch(`${screensEndpoint}/${encodeURIComponent(screenId)}/template`, {
        method: "PUT",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          assignedTemplate: templateId
        })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to update screen template (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = parseScreenSummary(await readJsonSafely(response));

      if (payload) {
        screens = sortScreens(screens.map((screen) => (screen.screenId === payload.screenId ? payload : screen)));
      }

      serviceMessage = "Screen template updated.";
    } catch (error) {
      screens = previousScreens;
      serviceMessage = error instanceof Error ? error.message : "Could not update screen template.";
    } finally {
      updatingScreenTemplateId = null;
    }
  };

  const renameScreen = async (screenId: string, nextName: string) => {
    if (renamingScreenId) {
      return;
    }

    const previousScreens = screens;
    renamingScreenId = screenId;

    screens = sortScreens(
      screens.map((screen) =>
        screen.screenId === screenId
          ? {
              ...screen,
              screenName: nextName
            }
          : screen
      )
    );

    try {
      const response = await fetch(`${screensEndpoint}/${encodeURIComponent(screenId)}/name`, {
        method: "PUT",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          screenName: nextName
        })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to rename screen (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = parseScreenSummary(await readJsonSafely(response));

      if (payload) {
        screens = sortScreens(screens.map((screen) => (screen.screenId === payload.screenId ? payload : screen)));
      }

      serviceMessage = "Screen renamed.";
    } catch (error) {
      screens = previousScreens;
      serviceMessage = error instanceof Error ? error.message : "Could not rename screen.";
    } finally {
      renamingScreenId = null;
    }
  };

  const loadPlugins = async () => {
    try {
      const response = await fetch(pluginEndpoint, {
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

  const parseIncomingState = (payload: unknown): ControlLiveState | null => {
    if (typeof payload !== "object" || payload === null) {
      return null;
    }

    const candidate = payload as Record<string, unknown>;

    if (candidate.state !== "idle" && candidate.state !== "live") {
      return null;
    }

    if (typeof candidate.blanked !== "boolean") {
      return null;
    }

    const readStringOrNull = (value: unknown): string | null => {
      if (typeof value !== "string") {
        return null;
      }

      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    };

    const readIntegerOrFallback = (value: unknown, fallback: number): number => {
      return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : fallback;
    };

    const parseMediaPlaybackState = (
      value: unknown
    ): { mediaId: string | null; playbackState: "playing" | "paused" | "stopped"; updatedAt: string } | undefined => {
      if (typeof value !== "object" || value === null) {
        return undefined;
      }

      const record = value as Record<string, unknown>;
      const mediaId = typeof record.mediaId === "string" ? record.mediaId.trim() : record.mediaId === null ? null : null;
      const playbackState = record.playbackState;

      if (playbackState !== "playing" && playbackState !== "paused" && playbackState !== "stopped") {
        return undefined;
      }

      const updatedAt =
        typeof record.updatedAt === "string" && record.updatedAt.trim().length > 0
          ? record.updatedAt
          : new Date().toISOString();

      return {
        mediaId,
        playbackState,
        updatedAt
      };
    };

    const rawSlide = Object.hasOwn(candidate, "slide") ? candidate.slide : null;
    const slideRecord =
      typeof rawSlide === "object" && rawSlide !== null
        ? (rawSlide as {
            id?: unknown;
            pluginType?: unknown;
            contentId?: unknown;
            title?: unknown;
            text?: unknown;
            content?: unknown;
            html?: unknown;
            [key: string]: unknown;
          })
        : null;

    const normalizedSlide = slideRecord
      ? {
          ...slideRecord,
          ...(typeof slideRecord.id === "string" ? { id: slideRecord.id } : { id: undefined }),
          ...(typeof slideRecord.pluginType === "string"
            ? { pluginType: slideRecord.pluginType }
            : { pluginType: undefined }),
          ...(typeof slideRecord.contentId === "string" ? { contentId: slideRecord.contentId } : { contentId: undefined }),
          ...(typeof slideRecord.title === "string" ? { title: slideRecord.title } : { title: undefined }),
          ...(typeof slideRecord.text === "string" ? { text: slideRecord.text } : { text: undefined }),
          ...(Object.hasOwn(slideRecord, "content") ? { content: slideRecord.content } : {}),
          ...(typeof slideRecord.html === "string" ? { html: slideRecord.html } : { html: undefined })
        }
      : null;

    return {
      state: candidate.state,
      slide: normalizedSlide,
      blanked: candidate.blanked,
      isLive: typeof candidate.isLive === "boolean" ? candidate.isLive : candidate.state === "live",
      transitionType:
        candidate.transitionType === TransitionType.Cut ||
        candidate.transitionType === TransitionType.Fade ||
        candidate.transitionType === TransitionType.SlideLeft ||
        candidate.transitionType === TransitionType.SlideRight
          ? candidate.transitionType
          : TransitionType.Fade,
      transitionDurationMs: readIntegerOrFallback(candidate.transitionDurationMs, 300),
      currentServiceId: readStringOrNull(candidate.currentServiceId),
      currentItemId: readStringOrNull(candidate.currentItemId),
      currentItemIndex: readIntegerOrFallback(candidate.currentItemIndex, 0),
      currentSlideIndex: readIntegerOrFallback(candidate.currentSlideIndex, 0),
      mediaPlaybackState: parseMediaPlaybackState(candidate.mediaPlaybackState),
      updatedAt: readStringOrNull(candidate.updatedAt) ?? undefined
    };
  };


  $effect(() => {
    if (customSlidesEditorOpen || songsEditorOpen || themeManagerOpen || pendingConfirmationOpen || serviceDialogsOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
    };
  });

  const handleSocketMessage = (event: MessageEvent<string>) => {
    try {
      const parsed = JSON.parse(event.data) as {
        type?: string;
        payload?: unknown;
      };

      if (parsed.type === "live:state") {
        const nextState = parseIncomingState(parsed.payload);

        if (nextState) {
          liveState = nextState;
        }

        return;
      }

      if (parsed.type === "display:connect" || parsed.type === "display:disconnect") {
        void loadScreens();
      }
    } catch {
      // Ignore malformed websocket frames
    }
  };

  const clearReconnectTimer = () => {
    if (reconnectTimer === null) {
      return;
    }

    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  };

  const scheduleReconnect = () => {
    if (reconnectTimer !== null) {
      return;
    }

    connectionStatus = "reconnecting";

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connectWebSocket();
    }, reconnectDelayMs);
  };

  const connectWebSocket = () => {
    clearReconnectTimer();

    if (websocket && websocket.readyState === WebSocket.OPEN) {
      return;
    }

    connectionStatus = "connecting";

    const socket = new WebSocket(wsUrl);
    websocket = socket;

    socket.addEventListener("open", () => {
      connectionStatus = "connected";
    });

    socket.addEventListener("message", (event) => {
      handleSocketMessage(event as MessageEvent<string>);
    });

    socket.addEventListener("close", () => {
      if (websocket === socket) {
        websocket = null;
      }

      scheduleReconnect();
    });

    socket.addEventListener("error", () => {
      connectionStatus = "disconnected";
    });
  };

  $effect(() => {
    void Promise.all([loadPlugins(), loadThemes(), loadViewTemplates(), loadScreens()]);
    window.addEventListener("keydown", handleGlobalKeydown);
    connectWebSocket();

    return () => {
      clearReconnectTimer();
      window.removeEventListener("keydown", handleGlobalKeydown);

      if (websocket) {
        websocket.close();
        websocket = null;
      }
    };
  });
</script>

<svelte:head>
  <title>Worship Presenter Control Panel</title>
</svelte:head>

<div class="shell">
  <TopNav connectionStatus={connectionStatus} onOpenSettings={openThemeManager} />

  {#if loadDialogOpen}
    <div
      class="service-load-overlay"
      role="presentation"
      tabindex="-1"
      onkeydown={(event) => {
        if (event.key === "Escape") {
          closeLoadDialog();
        }
      }}
      onclick={(event) => {
        if (event.currentTarget === event.target) {
          closeLoadDialog();
        }
      }}
    >
      <div class="service-load-dialog" role="dialog" aria-modal="true" aria-label="Load saved service">
        <header>
          <h2>Load Saved Service</h2>
          <button type="button" class="close" onclick={closeLoadDialog} disabled={serviceLoading}>Close</button>
        </header>

        {#if savedServices.length === 0}
          <p class="empty">No saved services found.</p>
        {:else}
          <div class="load-layout">
            <div class="saved-files" role="listbox" aria-label="Saved service files">
              {#each savedServices as saved (saved.fileName)}
                <button
                  type="button"
                  class:selected={selectedSavedFileName === saved.fileName}
                  onclick={() => void handleSavedFileSelection(saved.fileName)}
                >
                  <strong>{saved.serviceName}</strong>
                  <span>{saved.fileName}</span>
                  <small>{saved.itemCount} items • {formatSavedAt(saved.savedAt)}</small>
                </button>
              {/each}
            </div>

            <div class="preview">
              {#if loadPreview}
                <h3>Preview: {loadPreview.serviceName}</h3>
                <p>{loadPreview.itemCount} items • {loadPreview.warningCount} warnings</p>
                <ol>
                  {#each loadPreview.items as item (item.order + ':' + item.pluginType + ':' + item.contentId)}
                    <li>
                      <div>
                        <strong>{item.title}</strong>
                        <small>{item.pluginType} • {item.contentId}</small>
                        {#if item.themeId}
                          <small>Theme {item.themeId}</small>
                        {/if}
                        {#if item.hasWarning}
                          <small class="warning">Warning: {item.warnings.join(", ")}</small>
                        {/if}
                      </div>
                    </li>
                  {/each}
                </ol>
              {:else}
                <p class="empty">Choose a saved service to preview.</p>
              {/if}
            </div>
          </div>
        {/if}

        <footer>
          <button type="button" class="secondary" onclick={() => void refreshSavedServices()} disabled={savedServicesLoading || serviceLoading}>
            Refresh List
          </button>
          <button type="button" onclick={() => void confirmLoadService()} disabled={!selectedSavedFileName || serviceLoading}>
            {serviceLoading ? "Loading..." : "Load Service"}
          </button>
        </footer>
      </div>
    </div>
  {/if}

  {#if pendingConfirmationCopy}
    <div
      class="confirm-overlay"
      role="presentation"
      tabindex="-1"
      onkeydown={(event) => {
        if (event.key === "Escape") {
          dismissPendingConfirmation();
        }
      }}
      onclick={(event) => {
        if (event.currentTarget === event.target) {
          dismissPendingConfirmation();
        }
      }}
    >
      <div class="confirm-dialog" role="dialog" aria-modal="true" aria-label={pendingConfirmationCopy.title}>
        <h2>{pendingConfirmationCopy.title}</h2>
        <p>{pendingConfirmationCopy.message}</p>
        <div class="confirm-actions">
          <button type="button" class="cancel" onclick={dismissPendingConfirmation}>Cancel</button>
          <button type="button" class="confirm" onclick={confirmPendingAction}>{pendingConfirmationCopy.confirmLabel}</button>
        </div>
      </div>
    </div>
  {/if}

  {#if themeManagerOpen}
    <div
      class="theme-manager-overlay"
      role="presentation"
      tabindex="-1"
      onkeydown={(event) => {
        if (event.key === "Escape") {
          closeThemeManager();
        }
      }}
      onclick={(event) => {
        if (event.currentTarget === event.target) {
          closeThemeManager();
        }
      }}
    >
      <div class="theme-manager-dialog" role="dialog" aria-modal="true" aria-label="Theme manager dialog">
        <ThemeManager
          state={themeManagerState}
          onClose={closeThemeManager}
          onRefresh={() => {
            void loadThemes();
          }}
          onOpenCreate={openCreateThemeEditor}
          onOpenEdit={openEditThemeEditor}
          onDelete={deleteTheme}
          onCloseEditor={closeThemeEditor}
          onSaveTheme={saveThemeFromEditor}
        />
      </div>
    </div>
  {/if}

  {#if customSlidesEditorOpen}
    <div class="editor-overlay" role="presentation">
      <div class="editor-dialog" role="dialog" aria-modal="true" aria-label="Custom slides editor dialog">
        <CustomSlidesEditor
          title={customSlidesEditorTitle}
          slides={customSlidesEditorSlides}
          isSaving={customSlidesSaving}
          saveLabel={customSlidesEditorMode === "edit" ? "Save Changes" : "Create Slide Set"}
          onTitleChange={(value) => {
            customSlidesEditorTitle = value;
          }}
          onSlideTextChange={updateEditorSlideText}
          onAddSlide={() => {
            customSlidesEditorSlides = [...customSlidesEditorSlides, createEditorSlide("")];
          }}
          onRemoveSlide={removeEditorSlide}
          onMoveSlide={moveEditorSlide}
          onCancel={closeCustomSlidesEditor}
          onSave={saveCustomSlidesEditor}
        />
      </div>
    </div>
  {/if}

  {#if songsEditorOpen}
    <div class="editor-overlay" role="presentation">
      <div class="editor-dialog" role="dialog" aria-modal="true" aria-label="Songs editor dialog">
        <SongsEditor
          title={songsEditorTitle}
          author={songsEditorAuthor}
          songKey={songsEditorKey}
          copyright={songsEditorCopyright}
          sections={songsEditorSections}
          isSaving={songsSaving}
          saveLabel={songsEditorMode === "edit" ? "Save Song" : "Create Song"}
          onTitleChange={(value) => {
            songsEditorTitle = value;
          }}
          onAuthorChange={(value) => {
            songsEditorAuthor = value;
          }}
          onKeyChange={(value) => {
            songsEditorKey = value;
          }}
          onCopyrightChange={(value) => {
            songsEditorCopyright = value;
          }}
          onAddSection={() => {
            songsEditorSections = [...songsEditorSections, createSongEditorSection("verse")];
          }}
          onSectionTypeChange={updateSongEditorSectionType}
          onSectionLabelChange={updateSongEditorSectionLabel}
          onSectionLyricsChange={updateSongEditorSectionLyrics}
          onMoveSection={moveSongEditorSection}
          onRemoveSection={removeSongEditorSection}
          onCancel={closeSongsEditor}
          onSave={saveSongsEditor}
        />
      </div>
    </div>
  {/if}

  <main class="layout">
    <LibraryPanel
      plugins={plugins}
      {selectedPluginId}
      {libraryItemsByPlugin}
      {addingContentId}
      managePluginIds={[customSlidesPluginId, songsPluginId, imagesPluginId, mediaPluginId]}
      deletingContentId={deletingCustomSlidesId ?? deletingSongId ?? deletingImageId ?? deletingMediaId}
      songSearchQuery={songsSearchQuery}
      imageGroupOptions={imageGroupOptions}
      {assigningImageId}
      {creatingImageGroup}
      onAssignImageGroup={assignImageGroup}
      onCreateImageGroup={createImageGroup}
      onSongSearchQueryChange={handleSongSearchQueryChange}
      onPluginSelect={(pluginId) => {
        selectedPluginId = pluginId;
      }}
      onAddToService={addItemToService}
      onCreateItem={openCreateManagedLibraryItem}
      onEditItem={openEditManagedLibraryItem}
      onDeleteItem={deleteManagedLibraryItem}
    />

    <section class="service-column" aria-label="Service management panel">
      <div class="service-toolbar">
        <div>
          <h2>Current Service</h2>
          <p>
            {#if currentService}
              {currentService.name}
            {:else}
              No service created yet.
            {/if}
          </p>
        </div>
        <div class="service-toolbar-actions">
          <button type="button" class="secondary" disabled={!currentService || serviceSaving} onclick={() => void saveCurrentService()}>
            {serviceSaving ? "Saving..." : "Save"}
          </button>
          <button type="button" class="secondary" disabled={serviceLoading || savedServicesLoading} onclick={() => void openLoadDialog()}>
            {serviceLoading || savedServicesLoading ? "Loading..." : "Load"}
          </button>
          <button type="button" disabled={isCreatingService} onclick={createService}>
            {isCreatingService ? "Creating..." : "Create Service"}
          </button>
        </div>
      </div>

      {#if saveConfirmationMessage}
        <p class="service-message success">{saveConfirmationMessage}</p>
      {/if}

      {#if loadConfirmationMessage}
        <p class="service-message success">{loadConfirmationMessage}</p>
      {/if}

      {#if serviceMessage}
        <p class="service-message">{serviceMessage}</p>
      {/if}

      <ServiceBuilder
        items={serviceItems}
        selectedItemId={selectedServiceItemId}
        liveItemId={liveState.currentItemId ?? null}
        {themes}
        {themeUpdatingItemId}
        removingItemId={removingServiceItemId}
        onSelectItem={handleSelectServiceItem}
        onMoveItem={moveServiceItem}
        onRemoveItem={removeServiceItem}
        onThemeChange={updateServiceItemTheme}
      />
    </section>

    <PreviewPane {liveState} />

    <ScreenManagementPanel
      {screens}
      templates={viewTemplates}
      updatingTemplateScreenId={updatingScreenTemplateId}
      {renamingScreenId}
      onTemplateChange={updateScreenTemplate}
      onRename={renameScreen}
    />

    <LiveControls
      hasServiceItems={serviceItems.length > 0}
      isConnected={isConnected}
      isBlanked={liveState.blanked}
      transitionType={liveState.transitionType ?? TransitionType.Fade}
      mediaIsLive={liveState.slide?.pluginType === mediaPluginId}
      mediaPlaybackState={liveState.mediaPlaybackState?.playbackState ?? "stopped"}
      mediaPlaybackUpdating={mediaPlaybackUpdating}
      {transitionUpdating}
      onTransitionChange={handleTransitionChange}
      onGoLive={handleGoLive}
      onPrevious={handlePrevious}
      onNext={handleNext}
      onBlank={handleBlank}
      onMediaPlay={handleMediaPlay}
      onMediaPause={handleMediaPause}
      onMediaStop={handleMediaStop}
    />
  </main>
</div>

<style>
  :global(html, body) {
    margin: 0;
    min-height: 100%;
    background: #030712;
    color: #f8fafc;
    font-family: Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
  }

  :global(*) {
    box-sizing: border-box;
  }

  .shell {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: linear-gradient(180deg, #020617 0%, #0b1022 100%);
  }

  .confirm-overlay,
  .theme-manager-overlay,
  .editor-overlay,
  .service-load-overlay {
    position: fixed;
    inset: 0;
    background: rgba(2, 6, 23, 0.75);
    display: grid;
    place-items: center;
    padding: 1rem;
  }

  .confirm-overlay {
    z-index: 40;
  }

  .confirm-dialog {
    width: min(460px, 100%);
    border: 1px solid #334155;
    border-radius: 0.75rem;
    background: #0f172a;
    box-shadow: 0 24px 48px rgba(2, 6, 23, 0.45);
    padding: 1rem;
  }

  .confirm-dialog h2 {
    margin: 0;
    font-size: 0.95rem;
    color: #f8fafc;
  }

  .confirm-dialog p {
    margin: 0.7rem 0 0;
    color: #cbd5e1;
    font-size: 0.86rem;
  }

  .confirm-actions {
    margin-top: 0.9rem;
    display: flex;
    justify-content: flex-end;
    gap: 0.45rem;
  }

  .confirm-actions button {
    border-radius: 0.45rem;
    font: inherit;
    font-size: 0.8rem;
    font-weight: 600;
    padding: 0.35rem 0.62rem;
    cursor: pointer;
  }

  .confirm-actions button.cancel {
    border: 1px solid #334155;
    background: #1e293b;
    color: #e2e8f0;
  }

  .confirm-actions button.confirm {
    border: 1px solid #7f1d1d;
    background: #991b1b;
    color: #fee2e2;
  }

  .theme-manager-overlay {
    z-index: 30;
  }

  .theme-manager-dialog {
    width: min(980px, 100%);
    max-height: 92vh;
    overflow: auto;
  }

  .editor-overlay {
    z-index: 20;
  }

  .service-load-overlay {
    z-index: 35;
  }

  .service-load-dialog {
    width: min(1000px, 100%);
    max-height: 90vh;
    overflow: auto;
    border: 1px solid #334155;
    border-radius: 0.75rem;
    background: #0f172a;
    box-shadow: 0 24px 48px rgba(2, 6, 23, 0.45);
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .service-load-dialog header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .service-load-dialog header h2 {
    margin: 0;
    color: #f8fafc;
    font-size: 1rem;
  }

  .service-load-dialog .close,
  .service-load-dialog footer button {
    border: 1px solid #334155;
    border-radius: 0.45rem;
    background: #1e293b;
    color: #e2e8f0;
    font: inherit;
    font-size: 0.8rem;
    font-weight: 600;
    padding: 0.35rem 0.65rem;
    cursor: pointer;
  }

  .service-load-dialog footer button.secondary {
    background: #0f172a;
  }

  .service-load-dialog footer button:disabled,
  .service-load-dialog .close:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .service-load-dialog .load-layout {
    display: grid;
    grid-template-columns: minmax(250px, 320px) minmax(0, 1fr);
    gap: 0.75rem;
    min-height: 320px;
  }

  .service-load-dialog .saved-files {
    border: 1px solid #334155;
    border-radius: 0.6rem;
    background: #0b1220;
    padding: 0.45rem;
    display: grid;
    gap: 0.45rem;
    overflow: auto;
  }

  .service-load-dialog .saved-files button {
    text-align: left;
    border: 1px solid #334155;
    border-radius: 0.5rem;
    background: #111827;
    color: #e2e8f0;
    padding: 0.45rem 0.5rem;
    cursor: pointer;
    display: grid;
    gap: 0.15rem;
  }

  .service-load-dialog .saved-files button.selected {
    border-color: #38bdf8;
    box-shadow: 0 0 0 1px #0ea5e9 inset;
  }

  .service-load-dialog .saved-files button span,
  .service-load-dialog .saved-files button small {
    color: #94a3b8;
    font-size: 0.76rem;
  }

  .service-load-dialog .preview {
    border: 1px solid #334155;
    border-radius: 0.6rem;
    background: #0b1220;
    padding: 0.6rem;
    overflow: auto;
  }

  .service-load-dialog .preview h3 {
    margin: 0;
    font-size: 0.9rem;
    color: #f8fafc;
  }

  .service-load-dialog .preview p {
    margin: 0.35rem 0 0.6rem;
    color: #94a3b8;
    font-size: 0.8rem;
  }

  .service-load-dialog .preview ol {
    margin: 0;
    padding-left: 1rem;
    display: grid;
    gap: 0.5rem;
  }

  .service-load-dialog .preview li {
    color: #e2e8f0;
    font-size: 0.82rem;
  }

  .service-load-dialog .preview li div {
    display: grid;
    gap: 0.1rem;
  }

  .service-load-dialog .preview li small {
    color: #94a3b8;
    font-size: 0.72rem;
  }

  .service-load-dialog .preview li small.warning {
    color: #fca5a5;
  }

  .service-load-dialog .empty {
    color: #94a3b8;
    font-size: 0.85rem;
    margin: 0;
  }

  .service-load-dialog footer {
    display: flex;
    justify-content: flex-end;
    gap: 0.45rem;
  }

  .editor-dialog {
    width: min(900px, 100%);
    max-height: 90vh;
    overflow: auto;
  }

  .layout {
    flex: 1;
    display: grid;
    grid-template-columns: 1.15fr 1fr 1fr;
    grid-template-rows: minmax(0, 1fr) auto;
    grid-template-areas:
      "library service preview"
      "screens screens screens"
      "controls controls controls";
    gap: 0.85rem;
    padding: 0.85rem;
    min-height: 0;
  }

  :global(.library-panel) {
    grid-area: library;
  }

  .service-column {
    grid-area: service;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .service-toolbar {
    border: 1px solid #1f2937;
    border-radius: 0.75rem;
    padding: 0.7rem 0.8rem;
    background: #111827;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .service-toolbar h2 {
    margin: 0;
    font-size: 0.92rem;
    color: #e2e8f0;
  }

  .service-toolbar p {
    margin: 0.2rem 0 0;
    color: #94a3b8;
    font-size: 0.8rem;
  }

  .service-toolbar button {
    border: 1px solid #0f766e;
    border-radius: 0.5rem;
    background: #14b8a6;
    color: #042f2e;
    font: inherit;
    font-size: 0.82rem;
    font-weight: 600;
    padding: 0.4rem 0.7rem;
    cursor: pointer;
    white-space: nowrap;
  }

  .service-toolbar-actions {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .service-toolbar button.secondary {
    border-color: #334155;
    background: #1e293b;
    color: #e2e8f0;
  }

  .service-toolbar button:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }

  .service-message {
    margin: 0;
    border: 1px solid #334155;
    border-radius: 0.5rem;
    background: #0f172a;
    color: #cbd5e1;
    font-size: 0.8rem;
    padding: 0.45rem 0.6rem;
  }

  .service-message.success {
    border-color: #14532d;
    background: #052e16;
    color: #dcfce7;
  }

  :global([aria-label="Service builder panel"]) {
    flex: 1;
    min-height: 0;
  }

  :global([aria-label="Preview pane"]) {
    grid-area: preview;
  }

  :global([aria-label="Screen management panel"]) {
    grid-area: screens;
  }

  :global([aria-label="Live controls panel"]) {
    grid-area: controls;
  }

  @media (max-width: 1100px) {
    .layout {
      grid-template-columns: 1fr 1fr;
      grid-template-areas:
        "library service"
        "preview preview"
        "screens screens"
        "controls controls";
    }
  }

  @media (max-width: 760px) {
    .layout {
      grid-template-columns: 1fr;
      grid-template-areas:
        "library"
        "service"
        "preview"
        "screens"
        "controls";
    }

    .service-toolbar {
      flex-direction: column;
      align-items: stretch;
    }
  }
</style>
