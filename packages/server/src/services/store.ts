import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { AppDatabase } from "../db/client";
import { serviceItems, services } from "../db/schema";

export interface ServiceSummary {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceItemRecord {
  id: string;
  serviceId: string;
  pluginType: string;
  contentId: string;
  order: number;
  themeId: string | null;
}

export interface ServiceWithItems extends ServiceSummary {
  items: ServiceItemRecord[];
}

export interface CreateServiceInput {
  name: string;
}

export interface AddServiceItemInput {
  pluginType: string;
  contentId: string;
  themeId?: string | null;
}

export interface ReorderServiceItemsInput {
  itemIds: string[];
}

export interface ServiceStore {
  createService(input: CreateServiceInput): Promise<ServiceSummary>;
  listServices(limit?: number): Promise<ServiceSummary[]>;
  getLatestService(): Promise<ServiceSummary | null>;
  getServiceById(serviceId: string): Promise<ServiceWithItems | null>;
  addServiceItem(serviceId: string, input: AddServiceItemInput): Promise<ServiceItemRecord | null>;
  removeServiceItem(serviceId: string, itemId: string): Promise<boolean | null>;
  reorderServiceItems(serviceId: string, input: ReorderServiceItemsInput): Promise<ServiceItemRecord[] | null>;
  updateServiceItemTheme(serviceId: string, itemId: string, themeId: string | null): Promise<ServiceItemRecord | null>;
}

const parseId = (value: string): number | null => {
  if (!/^[1-9]\d*$/.test(value)) {
    return null;
  }

  const parsed = Number.parseInt(value, 10);

  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};


const toIsoString = (value: number | null): string => {
  if (!value) {
    return new Date(0).toISOString();
  }

  return new Date(value).toISOString();
};

const toServiceSummary = (row: typeof services.$inferSelect): ServiceSummary => {
  return {
    id: String(row.id),
    name: row.name,
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt)
  };
};

const toServiceItemRecord = (row: typeof serviceItems.$inferSelect): ServiceItemRecord => {
  return {
    id: String(row.id),
    serviceId: String(row.serviceId),
    pluginType: row.pluginType,
    contentId: row.contentId,
    order: row.order,
    themeId: row.themeId ? String(row.themeId) : null
  };
};

export class DatabaseServiceStore implements ServiceStore {
  private readonly db: AppDatabase;

  public constructor(db: AppDatabase) {
    this.db = db;
  }

  public async createService(input: CreateServiceInput): Promise<ServiceSummary> {
    const name = input.name.trim();

    this.db.insert(services).values({ name }).run();

    const created = this.db.select().from(services).orderBy(asc(services.id)).all().at(-1);

    if (!created) {
      throw new Error("Failed to create service");
    }

    return toServiceSummary(created);
  }

  public async listServices(limit?: number): Promise<ServiceSummary[]> {
    const numericLimit =
      typeof limit === "number" && Number.isInteger(limit) && limit > 0 ? limit : null;

    const query = this.db.select().from(services).orderBy(desc(services.createdAt), desc(services.id));

    const rows = numericLimit ? query.limit(numericLimit).all() : query.all();

    return rows.map((row) => toServiceSummary(row));
  }

  public async getLatestService(): Promise<ServiceSummary | null> {
    const latest = this.db
      .select()
      .from(services)
      .orderBy(desc(services.createdAt), desc(services.id))
      .limit(1)
      .get();

    return latest ? toServiceSummary(latest) : null;
  }

  public async getServiceById(serviceId: string): Promise<ServiceWithItems | null> {
    const parsedId = parseId(serviceId);

    if (!parsedId) {
      return null;
    }

    const serviceRow = this.db.select().from(services).where(eq(services.id, parsedId)).get();

    if (!serviceRow) {
      return null;
    }

    const items = this.db
      .select()
      .from(serviceItems)
      .where(eq(serviceItems.serviceId, parsedId))
      .orderBy(asc(serviceItems.order), asc(serviceItems.id))
      .all()
      .map((row) => toServiceItemRecord(row));

    return {
      ...toServiceSummary(serviceRow),
      items
    };
  }

  public async addServiceItem(serviceId: string, input: AddServiceItemInput): Promise<ServiceItemRecord | null> {
    const parsedServiceId = parseId(serviceId);

    if (!parsedServiceId) {
      return null;
    }

    const serviceRow = this.db.select({ id: services.id }).from(services).where(eq(services.id, parsedServiceId)).get();

    if (!serviceRow) {
      return null;
    }

    const maxOrderResult = this.db
      .select({ maxOrder: sql<number>`max(${serviceItems.order})` })
      .from(serviceItems)
      .where(eq(serviceItems.serviceId, parsedServiceId))
      .get();

    const nextOrder = (maxOrderResult?.maxOrder ?? -1) + 1;

    const parsedThemeId = input.themeId ? parseId(input.themeId) : null;

    this.db
      .insert(serviceItems)
      .values({
        serviceId: parsedServiceId,
        pluginType: input.pluginType,
        contentId: input.contentId,
        order: nextOrder,
        themeId: parsedThemeId
      })
      .run();

    this.touchService(parsedServiceId);

    const created = this.db
      .select()
      .from(serviceItems)
      .where(and(eq(serviceItems.serviceId, parsedServiceId), eq(serviceItems.order, nextOrder)))
      .orderBy(asc(serviceItems.id))
      .all()
      .at(-1);

    if (!created) {
      throw new Error("Failed to load created service item");
    }

    return toServiceItemRecord(created);
  }

  public async removeServiceItem(serviceId: string, itemId: string): Promise<boolean | null> {
    const parsedServiceId = parseId(serviceId);
    const parsedItemId = parseId(itemId);

    if (!parsedServiceId || !parsedItemId) {
      return null;
    }

    const existingService = this.db.select({ id: services.id }).from(services).where(eq(services.id, parsedServiceId)).get();

    if (!existingService) {
      return null;
    }

    const existingItem = this.db
      .select()
      .from(serviceItems)
      .where(and(eq(serviceItems.id, parsedItemId), eq(serviceItems.serviceId, parsedServiceId)))
      .get();

    if (!existingItem) {
      return false;
    }

    this.db
      .delete(serviceItems)
      .where(and(eq(serviceItems.id, parsedItemId), eq(serviceItems.serviceId, parsedServiceId)))
      .run();

    const remaining = this.db
      .select()
      .from(serviceItems)
      .where(eq(serviceItems.serviceId, parsedServiceId))
      .orderBy(asc(serviceItems.order), asc(serviceItems.id))
      .all();

    remaining.forEach((item, index) => {
      if (item.order !== index) {
        this.db.update(serviceItems).set({ order: index }).where(eq(serviceItems.id, item.id)).run();
      }
    });

    this.touchService(parsedServiceId);

    return true;
  }

  public async reorderServiceItems(serviceId: string, input: ReorderServiceItemsInput): Promise<ServiceItemRecord[] | null> {
    const parsedServiceId = parseId(serviceId);

    if (!parsedServiceId) {
      return null;
    }

    const existingService = this.db.select({ id: services.id }).from(services).where(eq(services.id, parsedServiceId)).get();

    if (!existingService) {
      return null;
    }

    const parsedItemIds = input.itemIds.map((itemId) => parseId(itemId));

    if (parsedItemIds.some((itemId) => itemId === null)) {
      return null;
    }

    const numericItemIds = parsedItemIds as number[];

    const currentItems = this.db
      .select()
      .from(serviceItems)
      .where(eq(serviceItems.serviceId, parsedServiceId))
      .orderBy(asc(serviceItems.order), asc(serviceItems.id))
      .all();

    if (currentItems.length !== numericItemIds.length) {
      return null;
    }

    const existingIdSet = new Set(currentItems.map((item) => item.id));
    const requestedIdSet = new Set(numericItemIds);

    if (existingIdSet.size !== requestedIdSet.size) {
      return null;
    }

    for (const itemId of requestedIdSet) {
      if (!existingIdSet.has(itemId)) {
        return null;
      }
    }

    numericItemIds.forEach((itemId, index) => {
      this.db.update(serviceItems).set({ order: index }).where(eq(serviceItems.id, itemId)).run();
    });

    this.touchService(parsedServiceId);

    const reordered = this.db
      .select()
      .from(serviceItems)
      .where(eq(serviceItems.serviceId, parsedServiceId))
      .orderBy(asc(serviceItems.order), asc(serviceItems.id))
      .all()
      .map((row) => toServiceItemRecord(row));

    return reordered;
  }

  public async updateServiceItemTheme(
    serviceId: string,
    itemId: string,
    themeId: string | null
  ): Promise<ServiceItemRecord | null> {
    const parsedServiceId = parseId(serviceId);
    const parsedItemId = parseId(itemId);

    if (!parsedServiceId || !parsedItemId) {
      return null;
    }

    const existingItem = this.db
      .select()
      .from(serviceItems)
      .where(and(eq(serviceItems.id, parsedItemId), eq(serviceItems.serviceId, parsedServiceId)))
      .get();

    if (!existingItem) {
      return null;
    }

    const parsedThemeId = themeId === null ? null : parseId(themeId);

    if (themeId !== null && !parsedThemeId) {
      return null;
    }

    this.db
      .update(serviceItems)
      .set({
        themeId: parsedThemeId
      })
      .where(and(eq(serviceItems.id, parsedItemId), eq(serviceItems.serviceId, parsedServiceId)))
      .run();

    this.touchService(parsedServiceId);

    const updated = this.db
      .select()
      .from(serviceItems)
      .where(and(eq(serviceItems.id, parsedItemId), eq(serviceItems.serviceId, parsedServiceId)))
      .get();

    return updated ? toServiceItemRecord(updated) : null;
  }

  private touchService(serviceId: number): void {
    this.db
      .update(services)
      .set({ updatedAt: sql`(unixepoch() * 1000)` })
      .where(eq(services.id, serviceId))
      .run();
  }
}

export class InMemoryServiceStore implements ServiceStore {
  private services: ServiceSummary[] = [];
  private itemsByService = new Map<string, ServiceItemRecord[]>();
  private nextServiceId = 1;
  private nextItemId = 1;

  public async createService(input: CreateServiceInput): Promise<ServiceSummary> {
    const now = new Date().toISOString();
    const service: ServiceSummary = {
      id: String(this.nextServiceId),
      name: input.name.trim(),
      createdAt: now,
      updatedAt: now
    };

    this.nextServiceId += 1;
    this.services.push(service);
    this.itemsByService.set(service.id, []);

    return { ...service };
  }

  public async listServices(limit?: number): Promise<ServiceSummary[]> {
    const numericLimit =
      typeof limit === "number" && Number.isInteger(limit) && limit > 0 ? limit : null;

    const sorted = [...this.services].sort((left, right) => {
      const createdDelta = Date.parse(right.createdAt) - Date.parse(left.createdAt);

      if (createdDelta !== 0) {
        return createdDelta;
      }

      return Number(right.id) - Number(left.id);
    });

    const result = numericLimit ? sorted.slice(0, numericLimit) : sorted;

    return result.map((service) => ({ ...service }));
  }

  public async getLatestService(): Promise<ServiceSummary | null> {
    const [latest] = await this.listServices(1);
    return latest ?? null;
  }

  public async getServiceById(serviceId: string): Promise<ServiceWithItems | null> {
    const service = this.services.find((entry) => entry.id === serviceId);

    if (!service) {
      return null;
    }

    const items = this.itemsByService.get(service.id) ?? [];

    return {
      ...service,
      items: items.map((item) => ({ ...item }))
    };
  }

  public async addServiceItem(serviceId: string, input: AddServiceItemInput): Promise<ServiceItemRecord | null> {
    const service = this.services.find((entry) => entry.id === serviceId);

    if (!service) {
      return null;
    }

    const items = this.itemsByService.get(service.id) ?? [];

    const item: ServiceItemRecord = {
      id: String(this.nextItemId),
      serviceId: service.id,
      pluginType: input.pluginType,
      contentId: input.contentId,
      order: items.length,
      themeId: input.themeId ?? null
    };

    this.nextItemId += 1;
    items.push(item);
    this.itemsByService.set(service.id, items);
    this.touchService(service.id);

    return { ...item };
  }

  public async removeServiceItem(serviceId: string, itemId: string): Promise<boolean | null> {
    const service = this.services.find((entry) => entry.id === serviceId);

    if (!service) {
      return null;
    }

    const items = this.itemsByService.get(service.id) ?? [];
    const nextItems = items.filter((item) => item.id !== itemId).map((item, index) => ({ ...item, order: index }));

    if (nextItems.length === items.length) {
      return false;
    }

    this.itemsByService.set(service.id, nextItems);
    this.touchService(service.id);

    return true;
  }

  public async reorderServiceItems(serviceId: string, input: ReorderServiceItemsInput): Promise<ServiceItemRecord[] | null> {
    const service = this.services.find((entry) => entry.id === serviceId);

    if (!service) {
      return null;
    }

    const items = this.itemsByService.get(service.id) ?? [];

    if (items.length !== input.itemIds.length) {
      return null;
    }

    const itemById = new Map(items.map((item) => [item.id, item]));

    if (new Set(input.itemIds).size !== input.itemIds.length) {
      return null;
    }

    const reordered: ServiceItemRecord[] = [];

    input.itemIds.forEach((itemId, index) => {
      const item = itemById.get(itemId);

      if (!item) {
        return;
      }

      reordered.push({
        ...item,
        order: index
      });
    });

    if (reordered.length !== items.length) {
      return null;
    }

    this.itemsByService.set(service.id, reordered);
    this.touchService(service.id);

    return reordered.map((item) => ({ ...item }));
  }

  public async updateServiceItemTheme(
    serviceId: string,
    itemId: string,
    themeId: string | null
  ): Promise<ServiceItemRecord | null> {
    const service = this.services.find((entry) => entry.id === serviceId);

    if (!service) {
      return null;
    }

    if (themeId !== null) {
      const parsedThemeId = Number.parseInt(themeId, 10);

      if (!Number.isInteger(parsedThemeId) || parsedThemeId <= 0) {
        return null;
      }
    }

    const items = this.itemsByService.get(service.id) ?? [];
    const itemIndex = items.findIndex((item) => item.id === itemId);

    if (itemIndex < 0) {
      return null;
    }

    const existing = items[itemIndex];

    if (!existing) {
      return null;
    }

    const updated: ServiceItemRecord = {
      ...existing,
      themeId
    };

    const nextItems = items.slice();
    nextItems[itemIndex] = updated;

    this.itemsByService.set(service.id, nextItems);
    this.touchService(service.id);

    return { ...updated };
  }

  private touchService(serviceId: string): void {
    const serviceIndex = this.services.findIndex((entry) => entry.id === serviceId);

    if (serviceIndex < 0) {
      return;
    }

    const current = this.services[serviceIndex];

    if (!current) {
      return;
    }

    this.services[serviceIndex] = {
      ...current,
      updatedAt: new Date().toISOString()
    };
  }
}

export const createServiceStore = (db: AppDatabase): ServiceStore => {
  return new DatabaseServiceStore(db);
};

export const createInMemoryServiceStore = (): ServiceStore => {
  return new InMemoryServiceStore();
};
