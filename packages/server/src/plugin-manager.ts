import type {
  Plugin,
  PluginContext,
  PluginEditorInfo,
  ResolvedSlide,
  SlideRenderer,
  SlideResolver,
  SlideResolverRequest,
  SlideType,
  ThemeEngine,
  ViewTemplate
} from "@worship-presenter/core";

export interface RegisteredSlideType {
  type: SlideType;
  renderer: SlideRenderer;
  pluginName: string;
}

export interface RegisteredSlideResolver {
  typeId: string;
  resolver: SlideResolver;
  pluginName: string;
}

export interface RegisteredEditor {
  typeId: string;
  editor: PluginEditorInfo;
  pluginName: string;
}

export interface RegisteredViewTemplate {
  template: ViewTemplate;
  pluginName: string;
}

interface PluginResources {
  slideTypeIds: Set<string>;
  slideResolverTypeIds: Set<string>;
  editorTypeIds: Set<string>;
  viewTemplateIds: Set<string>;
}

export interface PluginManagerOptions<DB = unknown> {
  db: DB;
  themeEngine: ThemeEngine;
}

export class PluginManager<DB = unknown> {
  private readonly db: DB;
  private readonly themeEngine: ThemeEngine;

  private readonly plugins = new Map<string, Plugin>();
  private readonly slideTypes = new Map<string, RegisteredSlideType>();
  private readonly slideResolvers = new Map<string, RegisteredSlideResolver>();
  private readonly editors = new Map<string, RegisteredEditor>();
  private readonly viewTemplates = new Map<string, RegisteredViewTemplate>();
  private readonly resourcesByPlugin = new Map<string, PluginResources>();

  public constructor(options: PluginManagerOptions<DB>) {
    this.db = options.db;
    this.themeEngine = options.themeEngine;
  }

  public async loadPlugins(plugins: Plugin[]): Promise<void> {
    for (const plugin of plugins) {
      await this.registerPlugin(plugin);
    }
  }

  public async registerPlugin(plugin: Plugin): Promise<void> {
    if (this.plugins.has(plugin.name)) {
      throw new Error(`Plugin "${plugin.name}" is already registered`);
    }

    const resources: PluginResources = {
      slideTypeIds: new Set<string>(),
      slideResolverTypeIds: new Set<string>(),
      editorTypeIds: new Set<string>(),
      viewTemplateIds: new Set<string>()
    };

    const context: PluginContext = {
      registerSlideType: (type, renderer) => {
        this.registerSlideType(plugin.name, type, renderer, resources);
      },
      registerSlideResolver: (typeId, resolver) => {
        this.registerSlideResolver(plugin.name, typeId, resolver, resources);
      },
      registerEditor: (typeId, editor) => {
        this.registerEditor(plugin.name, typeId, editor, resources);
      },
      registerViewTemplate: (template) => {
        this.registerViewTemplate(plugin.name, template, resources);
      },
      getDB: <T = DB>() => this.db as unknown as T,
      getThemeEngine: () => this.themeEngine
    };

    try {
      await plugin.initialize(context);
      this.plugins.set(plugin.name, plugin);
      this.resourcesByPlugin.set(plugin.name, resources);
    } catch (error) {
      this.rollbackResources(resources);
      await plugin.destroy();
      throw error;
    }
  }

  public async unloadPlugin(pluginName: string): Promise<boolean> {
    const plugin = this.plugins.get(pluginName);

    if (!plugin) {
      return false;
    }

    try {
      await plugin.destroy();
    } finally {
      this.cleanupPluginResources(pluginName);
      this.plugins.delete(pluginName);
      this.resourcesByPlugin.delete(pluginName);
    }

    return true;
  }

  public async unloadAll(): Promise<void> {
    for (const pluginName of [...this.plugins.keys()]) {
      await this.unloadPlugin(pluginName);
    }
  }

  public hasPlugin(pluginName: string): boolean {
    return this.plugins.has(pluginName);
  }

  public getPlugin(pluginName: string): Plugin | undefined {
    return this.plugins.get(pluginName);
  }

  public getPlugins(): Plugin[] {
    return [...this.plugins.values()];
  }

  public getSlideType(typeId: string): RegisteredSlideType | undefined {
    return this.slideTypes.get(typeId);
  }

  public getSlideTypes(): RegisteredSlideType[] {
    return [...this.slideTypes.values()];
  }

  public getSlideResolver(typeId: string): RegisteredSlideResolver | undefined {
    return this.slideResolvers.get(typeId);
  }

  public getSlideResolvers(): RegisteredSlideResolver[] {
    return [...this.slideResolvers.values()];
  }

  public async resolveSlides(request: SlideResolverRequest): Promise<ResolvedSlide[] | null> {
    const registered = this.slideResolvers.get(request.pluginType);

    if (!registered) {
      return null;
    }

    const resolved = await registered.resolver(request);

    if (!Array.isArray(resolved)) {
      return [];
    }

    return resolved;
  }

  public getEditor(typeId: string): RegisteredEditor | undefined {
    return this.editors.get(typeId);
  }

  public getEditors(): RegisteredEditor[] {
    return [...this.editors.values()];
  }

  public getViewTemplate(templateId: string): RegisteredViewTemplate | undefined {
    return this.viewTemplates.get(templateId);
  }

  public getViewTemplates(): RegisteredViewTemplate[] {
    return [...this.viewTemplates.values()];
  }

  private registerSlideType(
    pluginName: string,
    type: SlideType,
    renderer: SlideRenderer,
    resources: PluginResources
  ): void {
    if (this.slideTypes.has(type.id)) {
      throw new Error(`Slide type "${type.id}" is already registered`);
    }

    this.slideTypes.set(type.id, {
      type,
      renderer,
      pluginName
    });

    resources.slideTypeIds.add(type.id);
  }

  private registerSlideResolver(
    pluginName: string,
    typeId: string,
    resolver: SlideResolver,
    resources: PluginResources
  ): void {
    if (this.slideResolvers.has(typeId)) {
      throw new Error(`Slide resolver for type "${typeId}" is already registered`);
    }

    this.slideResolvers.set(typeId, {
      typeId,
      resolver,
      pluginName
    });

    resources.slideResolverTypeIds.add(typeId);
  }

  private registerEditor(
    pluginName: string,
    typeId: string,
    editor: PluginEditorInfo,
    resources: PluginResources
  ): void {
    if (this.editors.has(typeId)) {
      throw new Error(`Editor for type "${typeId}" is already registered`);
    }

    this.editors.set(typeId, {
      typeId,
      editor,
      pluginName
    });

    resources.editorTypeIds.add(typeId);
  }

  private registerViewTemplate(pluginName: string, template: ViewTemplate, resources: PluginResources): void {
    const templateId = template.id.trim();

    if (templateId.length === 0) {
      throw new Error("View template id must be a non-empty string");
    }

    if (this.viewTemplates.has(templateId)) {
      throw new Error(`View template "${templateId}" is already registered`);
    }

    const normalizedTemplate: ViewTemplate = {
      ...template,
      id: templateId,
      name: template.name.trim()
    };

    if (normalizedTemplate.name.length === 0) {
      throw new Error(`View template "${templateId}" must define a non-empty name`);
    }

    this.viewTemplates.set(templateId, {
      template: normalizedTemplate,
      pluginName
    });

    resources.viewTemplateIds.add(templateId);
  }

  private cleanupPluginResources(pluginName: string): void {
    const resources = this.resourcesByPlugin.get(pluginName);

    if (!resources) {
      return;
    }

    for (const typeId of resources.slideTypeIds) {
      this.slideTypes.delete(typeId);
    }

    for (const typeId of resources.slideResolverTypeIds) {
      this.slideResolvers.delete(typeId);
    }

    for (const typeId of resources.editorTypeIds) {
      this.editors.delete(typeId);
    }

    for (const templateId of resources.viewTemplateIds) {
      this.viewTemplates.delete(templateId);
    }
  }

  private rollbackResources(resources: PluginResources): void {
    for (const typeId of resources.slideTypeIds) {
      this.slideTypes.delete(typeId);
    }

    for (const typeId of resources.slideResolverTypeIds) {
      this.slideResolvers.delete(typeId);
    }

    for (const typeId of resources.editorTypeIds) {
      this.editors.delete(typeId);
    }

    for (const templateId of resources.viewTemplateIds) {
      this.viewTemplates.delete(templateId);
    }
  }
}
