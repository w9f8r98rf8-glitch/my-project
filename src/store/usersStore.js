import { randomUUID } from 'node:crypto';

/**
 * Strip sensitive fields from a user record before exposing it in API responses.
 */
export function toPublicUser(user) {
  return {
    id: user.id,
    username: user.username,
    createdAt: user.createdAt,
  };
}

/**
 * Create an isolated in-memory store for user accounts.
 */
export function createUsersStore() {
  const usersById = new Map();
  const userIdsByUsername = new Map();

  return {
    /** Look up a full user record (including passwordHash) by case-insensitive username. */
    findByUsername(username) {
      const userId = userIdsByUsername.get(username.toLowerCase());
      return userId ? usersById.get(userId) ?? null : null;
    },

    /** Return a public user object by ID, or null if not found. */
    getById(id) {
      const user = usersById.get(id);
      return user ? toPublicUser(user) : null;
    },

    /** Create and store a new user, returning the public user object. */
    create({ username, passwordHash }) {
      const normalized = username.toLowerCase();
      if (userIdsByUsername.has(normalized)) {
        return null;
      }

      const user = {
        id: randomUUID(),
        username,
        passwordHash,
        createdAt: new Date().toISOString(),
      };
      usersById.set(user.id, user);
      userIdsByUsername.set(normalized, user.id);
      return toPublicUser(user);
    },
  };
}
