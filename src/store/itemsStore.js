import { randomUUID } from 'node:crypto';

/**
 * Create an isolated in-memory store for item resources.
 */
export function createItemsStore() {
  const items = new Map();

  return {
    /** Return all stored items in insertion order. */
    list() {
      return Array.from(items.values());
    },

    /** Return a single item by ID, or null if not found. */
    getById(id) {
      return items.get(id) ?? null;
    },

    /** Create and store a new item. */
    create({ name, description = '', createdBy = null }) {
      const now = new Date().toISOString();
      const item = {
        id: randomUUID(),
        name,
        description,
        createdBy,
        createdAt: now,
        updatedAt: now,
      };
      items.set(item.id, item);
      return item;
    },

    /** Update an existing item by ID, or return null if not found. */
    update(id, updates) {
      const existing = items.get(id);
      if (!existing) {
        return null;
      }

      const updated = {
        ...existing,
        ...updates,
        updatedAt: new Date().toISOString(),
      };
      items.set(id, updated);
      return updated;
    },

    /** Delete an item by ID. Returns true if an item was removed. */
    remove(id) {
      return items.delete(id);
    },
  };
}
