<script lang="ts">
  import type { BackgroundGradient, BackgroundType, TextAlign } from "@worship-presenter/core";

  export interface ThemeEditorValue {
    id?: string;
    name: string;
    backgroundType: BackgroundType;
    backgroundColor?: string;
    backgroundGradient?: BackgroundGradient;
    backgroundImage?: string;
    fontFamily: string;
    fontSize: number;
    fontColor: string;
    textAlign: TextAlign;
    isDefault: boolean;
  }

  interface ThemePayloadBase {
    name: string;
    backgroundType: BackgroundType;
    fontFamily: string;
    fontSize: number;
    fontColor: string;
    textAlign: TextAlign;
    isDefault: boolean;
  }

  export type ThemeEditorPayload =
    | (ThemePayloadBase & { backgroundType: "solid"; backgroundColor: string })
    | (ThemePayloadBase & { backgroundType: "gradient"; backgroundGradient: BackgroundGradient })
    | (ThemePayloadBase & { backgroundType: "image"; backgroundImage: string });

  interface ThemeDraft {
    name: string;
    backgroundType: BackgroundType;
    backgroundColor: string;
    gradientType: "linear" | "radial";
    gradientColorOne: string;
    gradientColorTwo: string;
    gradientAngle: number;
    backgroundImage: string;
    fontFamily: string;
    fontSize: number;
    fontColor: string;
    textAlign: TextAlign;
    isDefault: boolean;
  }

  interface Props {
    mode: "create" | "edit";
    theme?: ThemeEditorValue | null;
    isSaving?: boolean;
    onCancel?: () => void;
    onSave?: (payload: ThemeEditorPayload) => void | Promise<void>;
  }

  const defaultDraft = (): ThemeDraft => ({
    name: "",
    backgroundType: "solid",
    backgroundColor: "#0f172a",
    gradientType: "linear",
    gradientColorOne: "#0ea5e9",
    gradientColorTwo: "#7c3aed",
    gradientAngle: 180,
    backgroundImage: "",
    fontFamily: "Inter",
    fontSize: 48,
    fontColor: "#ffffff",
    textAlign: "center",
    isDefault: false
  });

  const toDraft = (theme: ThemeEditorValue | null | undefined): ThemeDraft => {
    if (!theme) {
      return defaultDraft();
    }

    return {
      name: theme.name,
      backgroundType: theme.backgroundType,
      backgroundColor: theme.backgroundColor ?? "#0f172a",
      gradientType: theme.backgroundGradient?.type ?? "linear",
      gradientColorOne: theme.backgroundGradient?.colors?.[0] ?? "#0ea5e9",
      gradientColorTwo: theme.backgroundGradient?.colors?.[1] ?? "#7c3aed",
      gradientAngle:
        typeof theme.backgroundGradient?.angle === "number" && Number.isFinite(theme.backgroundGradient.angle)
          ? theme.backgroundGradient.angle
          : 180,
      backgroundImage: theme.backgroundImage ?? "",
      fontFamily: theme.fontFamily,
      fontSize: theme.fontSize,
      fontColor: theme.fontColor,
      textAlign: theme.textAlign,
      isDefault: theme.isDefault
    };
  };

  const parseNumberInput = (value: string, fallback: number): number => {
    const parsed = Number(value);

    if (!Number.isFinite(parsed)) {
      return fallback;
    }

    return parsed;
  };

  const escapeCssUrl = (value: string): string => {
    return value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
  };

  let {
    mode,
    theme: incomingTheme = null,
    isSaving = false,
    onCancel,
    onSave
  }: Props = $props();

  let draft = $state<ThemeDraft>(defaultDraft());

  $effect(() => {
    draft = toDraft(incomingTheme);
  });

  const title = $derived.by(() => (mode === "edit" ? "Edit Theme" : "Create Theme"));
  const saveLabel = $derived.by(() => {
    if (isSaving) {
      return mode === "edit" ? "Saving..." : "Creating...";
    }

    return mode === "edit" ? "Save Changes" : "Create Theme";
  });

  const isValid = $derived.by(() => {
    if (draft.name.trim().length === 0 || draft.fontFamily.trim().length === 0) {
      return false;
    }

    if (!Number.isFinite(draft.fontSize) || draft.fontSize < 12 || draft.fontSize > 200) {
      return false;
    }

    if (draft.backgroundType === "image") {
      return draft.backgroundImage.trim().length > 0;
    }

    return true;
  });

  const previewStyle = $derived.by(() => {
    const declarations = [
      `font-family: ${draft.fontFamily};`,
      `font-size: ${draft.fontSize}px;`,
      `color: ${draft.fontColor};`,
      `text-align: ${draft.textAlign};`
    ];

    if (draft.backgroundType === "solid") {
      declarations.push(`background-color: ${draft.backgroundColor};`);
    } else if (draft.backgroundType === "gradient") {
      if (draft.gradientType === "radial") {
        declarations.push(
          `background-image: radial-gradient(circle, ${draft.gradientColorOne}, ${draft.gradientColorTwo});`
        );
      } else {
        declarations.push(
          `background-image: linear-gradient(${draft.gradientAngle}deg, ${draft.gradientColorOne}, ${draft.gradientColorTwo});`
        );
      }
    } else if (draft.backgroundImage.trim().length > 0) {
      declarations.push(`background-image: url(\"${escapeCssUrl(draft.backgroundImage.trim())}\");`);
      declarations.push("background-size: cover;");
      declarations.push("background-position: center;");
      declarations.push("background-repeat: no-repeat;");
    } else {
      declarations.push("background-color: #0f172a;");
    }

    return declarations.join(" ");
  });

  const buildPayload = (): ThemeEditorPayload => {
    const base: ThemePayloadBase = {
      name: draft.name.trim(),
      backgroundType: draft.backgroundType,
      fontFamily: draft.fontFamily.trim(),
      fontSize: Math.round(draft.fontSize),
      fontColor: draft.fontColor,
      textAlign: draft.textAlign,
      isDefault: draft.isDefault
    };

    if (draft.backgroundType === "solid") {
      return {
        ...base,
        backgroundType: "solid",
        backgroundColor: draft.backgroundColor
      };
    }

    if (draft.backgroundType === "gradient") {
      return {
        ...base,
        backgroundType: "gradient",
        backgroundGradient: {
          type: draft.gradientType,
          colors: [draft.gradientColorOne, draft.gradientColorTwo],
          angle: draft.gradientAngle
        }
      };
    }

    return {
      ...base,
      backgroundType: "image",
      backgroundImage: draft.backgroundImage.trim()
    };
  };

  const saveTheme = () => {
    if (!isValid || isSaving) {
      return;
    }

    void onSave?.(buildPayload());
  };

  const handleImageFileChange = (event: Event) => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    const reader = new FileReader();

    reader.addEventListener("load", () => {
      if (typeof reader.result === "string") {
        draft.backgroundImage = reader.result;
      }
    });

    reader.readAsDataURL(file);
  };
</script>

<section class="editor" aria-label="Theme editor">
  <header>
    <h3>{title}</h3>
    <p>Configure background and text styles for this theme.</p>
  </header>

  <div class="grid">
    <label class="field">
      <span>Theme name</span>
      <input
        aria-label="Theme name"
        type="text"
        value={draft.name}
        placeholder="e.g. Sunday Morning"
        oninput={(event) => {
          draft.name = (event.currentTarget as HTMLInputElement).value;
        }}
      />
    </label>

    <label class="field">
      <span>Background type</span>
      <select
        aria-label="Background type"
        value={draft.backgroundType}
        onchange={(event) => {
          draft.backgroundType = (event.currentTarget as HTMLSelectElement).value as BackgroundType;
        }}
      >
        <option value="solid">Solid</option>
        <option value="gradient">Gradient</option>
        <option value="image">Image</option>
      </select>
    </label>

    {#if draft.backgroundType === "solid"}
      <label class="field">
        <span>Solid color</span>
        <input
          aria-label="Solid color"
          type="color"
          value={draft.backgroundColor}
          oninput={(event) => {
            draft.backgroundColor = (event.currentTarget as HTMLInputElement).value;
          }}
        />
      </label>
    {/if}

    {#if draft.backgroundType === "gradient"}
      <div class="field-group" aria-label="Gradient editor">
        <label class="field">
          <span>Gradient type</span>
          <select
            aria-label="Gradient type"
            value={draft.gradientType}
            onchange={(event) => {
              draft.gradientType = (event.currentTarget as HTMLSelectElement).value as "linear" | "radial";
            }}
          >
            <option value="linear">Linear</option>
            <option value="radial">Radial</option>
          </select>
        </label>

        <label class="field">
          <span>Gradient color 1</span>
          <input
            aria-label="Gradient color 1"
            type="color"
            value={draft.gradientColorOne}
            oninput={(event) => {
              draft.gradientColorOne = (event.currentTarget as HTMLInputElement).value;
            }}
          />
        </label>

        <label class="field">
          <span>Gradient color 2</span>
          <input
            aria-label="Gradient color 2"
            type="color"
            value={draft.gradientColorTwo}
            oninput={(event) => {
              draft.gradientColorTwo = (event.currentTarget as HTMLInputElement).value;
            }}
          />
        </label>

        <label class="field">
          <span>Gradient angle</span>
          <input
            aria-label="Gradient angle"
            type="number"
            min="0"
            max="360"
            value={draft.gradientAngle}
            oninput={(event) => {
              draft.gradientAngle = parseNumberInput((event.currentTarget as HTMLInputElement).value, 180);
            }}
          />
        </label>
      </div>
    {/if}

    {#if draft.backgroundType === "image"}
      <div class="field-group" aria-label="Image background editor">
        <label class="field">
          <span>Image URL</span>
          <input
            aria-label="Image URL"
            type="url"
            value={draft.backgroundImage}
            placeholder="https://example.com/background.jpg"
            oninput={(event) => {
              draft.backgroundImage = (event.currentTarget as HTMLInputElement).value;
            }}
          />
        </label>

        <label class="field">
          <span>Upload image</span>
          <input aria-label="Upload image" type="file" accept="image/*" onchange={handleImageFileChange} />
        </label>
      </div>
    {/if}

    <label class="field">
      <span>Font family</span>
      <input
        aria-label="Font family"
        type="text"
        value={draft.fontFamily}
        placeholder="Inter"
        oninput={(event) => {
          draft.fontFamily = (event.currentTarget as HTMLInputElement).value;
        }}
      />
    </label>

    <label class="field">
      <span>Font size</span>
      <input
        aria-label="Font size"
        type="number"
        min="12"
        max="200"
        value={draft.fontSize}
        oninput={(event) => {
          draft.fontSize = parseNumberInput((event.currentTarget as HTMLInputElement).value, 48);
        }}
      />
    </label>

    <label class="field">
      <span>Font color</span>
      <input
        aria-label="Font color"
        type="color"
        value={draft.fontColor}
        oninput={(event) => {
          draft.fontColor = (event.currentTarget as HTMLInputElement).value;
        }}
      />
    </label>

    <label class="field">
      <span>Text align</span>
      <select
        aria-label="Text align"
        value={draft.textAlign}
        onchange={(event) => {
          draft.textAlign = (event.currentTarget as HTMLSelectElement).value as TextAlign;
        }}
      >
        <option value="left">Left</option>
        <option value="center">Center</option>
        <option value="right">Right</option>
      </select>
    </label>

    <label class="field checkbox">
      <input
        aria-label="Set as default"
        type="checkbox"
        checked={draft.isDefault}
        onchange={(event) => {
          draft.isDefault = (event.currentTarget as HTMLInputElement).checked;
        }}
      />
      <span>Set as default theme</span>
    </label>
  </div>

  <div class="preview-shell">
    <p class="preview-label">Theme preview</p>
    <div class="preview" style={previewStyle}>
      <p>Amazing Grace</p>
      <small>How sweet the sound</small>
    </div>
  </div>

  <footer>
    <button type="button" onclick={() => onCancel?.()} disabled={isSaving}>Cancel</button>
    <button type="button" class="primary" onclick={saveTheme} disabled={!isValid || isSaving}>{saveLabel}</button>
  </footer>
</section>

<style>
  .editor {
    border: 1px solid #334155;
    border-radius: 0.75rem;
    background: #0b1220;
    padding: 0.85rem;
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
  }

  h3 {
    margin: 0;
    font-size: 0.98rem;
    color: #f8fafc;
  }

  p {
    margin: 0.35rem 0 0;
    color: #94a3b8;
    font-size: 0.82rem;
  }

  .grid {
    display: grid;
    gap: 0.6rem;
    grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    color: #cbd5e1;
    font-size: 0.8rem;
  }

  .field.checkbox {
    flex-direction: row;
    align-items: center;
    gap: 0.45rem;
    align-self: end;
  }

  .field-group {
    border: 1px solid #1f2937;
    border-radius: 0.6rem;
    background: #0f172a;
    padding: 0.55rem;
    display: grid;
    gap: 0.5rem;
    grid-column: 1 / -1;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  }

  input,
  select {
    width: 100%;
    border: 1px solid #334155;
    border-radius: 0.45rem;
    background: #111827;
    color: #f8fafc;
    font: inherit;
    padding: 0.4rem 0.5rem;
  }

  input[type="color"] {
    min-height: 2.05rem;
    padding: 0.15rem;
  }

  input[type="checkbox"] {
    width: auto;
  }

  .preview-shell {
    border: 1px solid #1f2937;
    border-radius: 0.65rem;
    padding: 0.55rem;
    background: #0f172a;
  }

  .preview-label {
    margin: 0;
    color: #cbd5e1;
    font-size: 0.78rem;
  }

  .preview {
    margin-top: 0.45rem;
    border: 1px solid #475569;
    border-radius: 0.55rem;
    min-height: 150px;
    display: grid;
    place-content: center;
    gap: 0.35rem;
    padding: 1rem;
    overflow: hidden;
  }

  .preview p {
    margin: 0;
    font-size: inherit;
    color: inherit;
    font-weight: 700;
  }

  .preview small {
    font-size: 0.6em;
    color: inherit;
    opacity: 0.9;
  }

  footer {
    display: flex;
    justify-content: flex-end;
    gap: 0.45rem;
  }

  button {
    border: 1px solid #334155;
    border-radius: 0.45rem;
    background: #1f2937;
    color: #f8fafc;
    font: inherit;
    font-size: 0.8rem;
    font-weight: 600;
    padding: 0.36rem 0.6rem;
    cursor: pointer;
  }

  button.primary {
    border-color: #1d4ed8;
    background: #2563eb;
    color: #eff6ff;
  }

  button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
</style>
