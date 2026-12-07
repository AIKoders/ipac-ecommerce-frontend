import type { Page } from '../../../domain';
import type { KartList } from '../transport/client';

/**
 * PROVISIONAL generic mappers: they read Kart's snake_case as the camelCase of
 * the domain model. Each area replaces them with explicit wire types and a
 * mapper of its own as its phase lands; this file shrinks until it is gone.
 */

const camel = (key: string) => key.replace(/_([a-z0-9])/g, (_, char: string) => char.toUpperCase());

/** Kart writes snake_case; the domain model is camelCase. */
function camelize<T>(value: unknown): T {
  if (Array.isArray(value)) return value.map((item) => camelize(item)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, inner]) => [camel(key), camelize(inner)])) as T;
  }
  return value as T;
}

const snake = (key: string) => key.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`);

export function snakeize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(snakeize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, inner]) => [snake(key), snakeize(inner)]));
  }
  return value;
}

export const adapt = {
  page<T>(list: KartList<unknown>): Page<T> {
    const items = camelize<T[]>(list.data);
    const total = typeof list.total_count === 'number' ? list.total_count : items.length;
    return { items, hasMore: list.has_more, nextCursor: list.next_cursor, totalCount: total };
  },
  resource: <T>(dto: unknown): T => camelize<T>(dto),
};
