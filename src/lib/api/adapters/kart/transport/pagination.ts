/**
 * Kart caps `limit` at 100 and binds a cursor to the list it came from. These
 * two helpers keep every caller inside those rules: `clampLimit` for one page,
 * `walk` for "all of it".
 */
import { ApiError, listAll, type Page } from '../../../domain';

const MAX_LIMIT = 100;

export function clampLimit(limit: number): number {
  if (Number.isNaN(limit)) return MAX_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.trunc(limit)));
}

/**
 * Follows `next_cursor` to the end. A `cursor_mismatch` means the list changed
 * under us (or the cursor is stale), so the walk restarts from the top once; a
 * second mismatch is a real problem and surfaces.
 */
export async function walk<T>(fetchPage: (cursor?: string) => Promise<Page<T>>): Promise<T[]> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await listAll(fetchPage);
    } catch (error) {
      if (attempt === 0 && error instanceof ApiError && error.code === 'cursor_mismatch') continue;
      throw error;
    }
  }
}
