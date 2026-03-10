import type { CustomSlideSetPayload, EditableSongSection, EditorSlide, LibraryItemSummary, LoadSongsLibraryOptions, SongApiRecord, SongSectionType } from "$lib/types";
import { customSlidesEndpoint, songsEndpoint } from "$lib/utils/constants";
import { createEditorSlide, createSongEditorSection, defaultLabelForSongSection } from "$lib/utils/library";

type FetchLike = typeof fetch;

export interface EditorsStateOptions {
  fetchFn?: FetchLike;
  setMessage?: (message: string | null) => void;
  loadCustomSlidesLibrary?: () => Promise<unknown>;
  loadSongsLibrary?: (options?: LoadSongsLibraryOptions) => Promise<unknown>;
}

export interface EditorsState {
  customSlidesOpen: boolean;
  customSlidesMode: "create" | "edit";
  customSlidesEditingSetId: string | null;
  customSlidesTitle: string;
  customSlidesSlides: EditorSlide[];
  customSlidesSaving: boolean;
  songsOpen: boolean;
  songsMode: "create" | "edit";
  songsEditingId: string | null;
  songsTitle: string;
  songsAuthor: string;
  songsKey: string;
  songsCopyright: string;
  songsSections: EditableSongSection[];
  songsSaving: boolean;
  readonly anyOpen: boolean;
  openCreateCustomSlides: () => void;
  openEditCustomSlides: (item: LibraryItemSummary) => Promise<void>;
  closeCustomSlides: () => void;
  setCustomSlidesTitle: (value: string) => void;
  addCustomSlide: () => void;
  updateCustomSlideText: (slideId: string, value: string) => void;
  moveCustomSlide: (slideId: string, direction: "up" | "down") => void;
  removeCustomSlide: (slideId: string) => void;
  saveCustomSlides: () => Promise<void>;
  openCreateSongs: () => void;
  openEditSongs: (item: LibraryItemSummary) => Promise<void>;
  closeSongs: () => void;
  setSongsTitle: (value: string) => void;
  setSongsAuthor: (value: string) => void;
  setSongsKey: (value: string) => void;
  setSongsCopyright: (value: string) => void;
  addSongSection: () => void;
  updateSongSectionType: (sectionId: string, value: SongSectionType) => void;
  updateSongSectionLabel: (sectionId: string, value: string) => void;
  updateSongSectionLyrics: (sectionId: string, value: string) => void;
  moveSongSection: (sectionId: string, direction: "up" | "down") => void;
  removeSongSection: (sectionId: string) => void;
  saveSongs: () => Promise<void>;
}

export const createEditorsState = (options: EditorsStateOptions = {}): EditorsState => {
  const fetchFn = options.fetchFn ?? fetch;
  const setMessage = options.setMessage ?? (() => undefined);
  const loadCustomSlidesLibrary = options.loadCustomSlidesLibrary ?? (() => Promise.resolve());
  const loadSongsLibrary = options.loadSongsLibrary ?? (() => Promise.resolve());

  let customSlidesOpen = $state(false);
  let customSlidesMode = $state<"create" | "edit">("create");
  let customSlidesEditingSetId = $state<string | null>(null);
  let customSlidesTitle = $state("");
  let customSlidesSlides = $state<EditorSlide[]>([]);
  let customSlidesSaving = $state(false);

  let songsOpen = $state(false);
  let songsMode = $state<"create" | "edit">("create");
  let songsEditingId = $state<string | null>(null);
  let songsTitle = $state("");
  let songsAuthor = $state("");
  let songsKey = $state("");
  let songsCopyright = $state("");
  let songsSections = $state<EditableSongSection[]>([]);
  let songsSaving = $state(false);

  const anyOpen = $derived.by(() => customSlidesOpen || songsOpen);

  const resetCustomSlidesEditor = () => {
    customSlidesMode = "create";
    customSlidesEditingSetId = null;
    customSlidesTitle = "";
    customSlidesSlides = [createEditorSlide("")];
    customSlidesSaving = false;
  };

  const resetSongsEditor = () => {
    songsMode = "create";
    songsEditingId = null;
    songsTitle = "";
    songsAuthor = "";
    songsKey = "";
    songsCopyright = "";
    songsSections = [createSongEditorSection("verse", { overrides: { label: "Verse 1" } })];
    songsSaving = false;
  };

  const openCreateCustomSlides = () => {
    customSlidesOpen = true;
    resetCustomSlidesEditor();
  };

  const openEditCustomSlides = async (item: LibraryItemSummary) => {
    try {
      customSlidesSaving = false;

      const response = await fetchFn(`${customSlidesEndpoint}/${item.id}`, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load custom slides (${response.status})`);
      }

      const payload = (await response.json()) as CustomSlideSetPayload;

      customSlidesOpen = true;
      customSlidesMode = "edit";
      customSlidesEditingSetId = payload.id;
      customSlidesTitle = payload.title;
      customSlidesSlides = payload.slides.map((slide) => createEditorSlide(slide.text));

      if (customSlidesSlides.length === 0) {
        customSlidesSlides = [createEditorSlide("")];
      }
    } catch {
      setMessage("Could not load this custom slide set.");
    }
  };

  const closeCustomSlides = () => {
    customSlidesOpen = false;
    customSlidesSaving = false;
  };

  const setCustomSlidesTitle = (value: string) => {
    customSlidesTitle = value;
  };

  const addCustomSlide = () => {
    customSlidesSlides = [...customSlidesSlides, createEditorSlide("")];
  };

  const updateCustomSlideText = (slideId: string, value: string) => {
    customSlidesSlides = customSlidesSlides.map((slide) =>
      slide.id === slideId
        ? {
            ...slide,
            text: value
          }
        : slide
    );
  };

  const moveCustomSlide = (slideId: string, direction: "up" | "down") => {
    const index = customSlidesSlides.findIndex((slide) => slide.id === slideId);

    if (index < 0) {
      return;
    }

    const target = direction === "up" ? index - 1 : index + 1;

    if (target < 0 || target >= customSlidesSlides.length) {
      return;
    }

    const next = [...customSlidesSlides];
    const [moved] = next.splice(index, 1);

    if (!moved) {
      return;
    }

    next.splice(target, 0, moved);
    customSlidesSlides = next;
  };

  const removeCustomSlide = (slideId: string) => {
    const next = customSlidesSlides.filter((slide) => slide.id !== slideId);
    customSlidesSlides = next.length > 0 ? next : [createEditorSlide("")];
  };

  const saveCustomSlides = async () => {
    if (customSlidesSaving) {
      return;
    }

    const title = customSlidesTitle.trim();
    const slides = customSlidesSlides
      .map((slide) => ({
        text: slide.text.trim()
      }))
      .filter((slide) => slide.text.length > 0);

    if (title.length === 0 || slides.length === 0) {
      setMessage("Title and at least one slide are required.");
      return;
    }

    customSlidesSaving = true;

    try {
      const endpoint =
        customSlidesMode === "edit" && customSlidesEditingSetId
          ? `${customSlidesEndpoint}/${customSlidesEditingSetId}`
          : customSlidesEndpoint;
      const method = customSlidesMode === "edit" ? "PUT" : "POST";

      const response = await fetchFn(endpoint, {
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
      setMessage(customSlidesMode === "edit" ? "Custom slide set updated." : "Custom slide set created.");
      closeCustomSlides();
    } catch {
      setMessage("Could not save custom slide set.");
      customSlidesSaving = false;
    }
  };

  const openCreateSongs = () => {
    songsOpen = true;
    resetSongsEditor();
  };

  const openEditSongs = async (item: LibraryItemSummary) => {
    try {
      songsSaving = false;

      const response = await fetchFn(`${songsEndpoint}/${item.id}`, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load song (${response.status})`);
      }

      const payload = (await response.json()) as SongApiRecord;

      songsOpen = true;
      songsMode = "edit";
      songsEditingId = payload.id;
      songsTitle = payload.title;
      songsAuthor = payload.author ?? "";
      songsKey = payload.key ?? "";
      songsCopyright = payload.copyright ?? "";
      songsSections = (payload.sections ?? [])
        .slice()
        .sort((left, right) => left.order - right.order)
        .map((section, index) =>
          createSongEditorSection(section.type, {
            nextIndex: index,
            overrides: {
              label: section.label ?? defaultLabelForSongSection(section.type, index),
              lyrics: section.lyrics ?? ""
            }
          })
        );

      if (songsSections.length === 0) {
        songsSections = [createSongEditorSection("verse", { overrides: { label: "Verse 1" } })];
      }
    } catch {
      setMessage("Could not load this song.");
    }
  };

  const closeSongs = () => {
    songsOpen = false;
    songsSaving = false;
  };

  const setSongsTitle = (value: string) => {
    songsTitle = value;
  };

  const setSongsAuthor = (value: string) => {
    songsAuthor = value;
  };

  const setSongsKey = (value: string) => {
    songsKey = value;
  };

  const setSongsCopyright = (value: string) => {
    songsCopyright = value;
  };

  const addSongSection = () => {
    songsSections = [...songsSections, createSongEditorSection("verse", { nextIndex: songsSections.length })];
  };

  const updateSongSectionType = (sectionId: string, value: SongSectionType) => {
    songsSections = songsSections.map((section, index) => {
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

  const updateSongSectionLabel = (sectionId: string, value: string) => {
    songsSections = songsSections.map((section) =>
      section.id === sectionId
        ? {
            ...section,
            label: value
          }
        : section
    );
  };

  const updateSongSectionLyrics = (sectionId: string, value: string) => {
    songsSections = songsSections.map((section) =>
      section.id === sectionId
        ? {
            ...section,
            lyrics: value
          }
        : section
    );
  };

  const moveSongSection = (sectionId: string, direction: "up" | "down") => {
    const index = songsSections.findIndex((section) => section.id === sectionId);

    if (index < 0) {
      return;
    }

    const target = direction === "up" ? index - 1 : index + 1;

    if (target < 0 || target >= songsSections.length) {
      return;
    }

    const next = [...songsSections];
    const [moved] = next.splice(index, 1);

    if (!moved) {
      return;
    }

    next.splice(target, 0, moved);
    songsSections = next;
  };

  const removeSongSection = (sectionId: string) => {
    const next = songsSections.filter((section) => section.id !== sectionId);
    songsSections = next.length > 0 ? next : [createSongEditorSection("verse", { overrides: { label: "Verse 1" } })];
  };

  const saveSongs = async () => {
    if (songsSaving) {
      return;
    }

    const title = songsTitle.trim();
    const author = songsAuthor.trim();
    const songKey = songsKey.trim();
    const copyright = songsCopyright.trim();
    const sections = songsSections
      .map((section, index) => ({
        type: section.type,
        label: section.label.trim().length > 0 ? section.label.trim() : defaultLabelForSongSection(section.type, index),
        lyrics: section.lyrics.trim(),
        order: index
      }))
      .filter((section) => section.lyrics.length > 0);

    if (title.length === 0 || sections.length === 0) {
      setMessage("Song title and at least one section with lyrics are required.");
      return;
    }

    songsSaving = true;

    try {
      const endpoint = songsMode === "edit" && songsEditingId ? `${songsEndpoint}/${songsEditingId}` : songsEndpoint;
      const method = songsMode === "edit" ? "PUT" : "POST";

      const response = await fetchFn(endpoint, {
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
      setMessage(songsMode === "edit" ? "Song updated." : "Song created.");
      closeSongs();
    } catch {
      setMessage("Could not save song.");
      songsSaving = false;
    }
  };

  return {
    get customSlidesOpen() {
      return customSlidesOpen;
    },
    get customSlidesMode() {
      return customSlidesMode;
    },
    get customSlidesEditingSetId() {
      return customSlidesEditingSetId;
    },
    get customSlidesTitle() {
      return customSlidesTitle;
    },
    get customSlidesSlides() {
      return customSlidesSlides;
    },
    get customSlidesSaving() {
      return customSlidesSaving;
    },
    get songsOpen() {
      return songsOpen;
    },
    get songsMode() {
      return songsMode;
    },
    get songsEditingId() {
      return songsEditingId;
    },
    get songsTitle() {
      return songsTitle;
    },
    get songsAuthor() {
      return songsAuthor;
    },
    get songsKey() {
      return songsKey;
    },
    get songsCopyright() {
      return songsCopyright;
    },
    get songsSections() {
      return songsSections;
    },
    get songsSaving() {
      return songsSaving;
    },
    get anyOpen() {
      return anyOpen;
    },
    openCreateCustomSlides,
    openEditCustomSlides,
    closeCustomSlides,
    setCustomSlidesTitle,
    addCustomSlide,
    updateCustomSlideText,
    moveCustomSlide,
    removeCustomSlide,
    saveCustomSlides,
    openCreateSongs,
    openEditSongs,
    closeSongs,
    setSongsTitle,
    setSongsAuthor,
    setSongsKey,
    setSongsCopyright,
    addSongSection,
    updateSongSectionType,
    updateSongSectionLabel,
    updateSongSectionLyrics,
    moveSongSection,
    removeSongSection,
    saveSongs
  };
};
