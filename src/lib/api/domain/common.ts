/**
 * Shapes every area shares: money, media and cursor pages. The domain model is
 * owned by the frontend and written in camelCase; adapters map their backend
 * into it, so a change in a wire format is absorbed in `adapters/` only.
 *
 * Conventions shared with Kart:
 * - IDs are opaque strings (`prod_…`, `var_…`, `ord_…`).
 * - Money is an integer amount in minor units plus an ISO currency.
 * - Timestamps are ISO 8601 strings.
 * - Text is already in the request's locale.
 */

export interface Money {
  /** Minor units: 2875 is $28.75. */
  amount: number;
  currency: string;
}

export interface Media {
  url: string;
  width: number;
  height: number;
  alt: string;
  /** Ready-made `srcset`, when the source has more than one width. */
  srcset?: string;
}

/** A page of a cursor-paginated list (Kart: `{ object: "list", data, has_more, next_cursor }`). */
export interface Page<T> {
  items: T[];
  hasMore: boolean;
  nextCursor: string | null;
  totalCount: number;
}

/**
 * Walks a cursor-paginated list to its end. Callers that need "all of it"
 * (sitemap, static paths) use this instead of asking for one oversized page.
 */
export async function listAll<T>(fetchPage: (cursor?: string) => Promise<Page<T>>): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  do {
    const page = await fetchPage(cursor);
    items.push(...page.items);
    cursor = page.hasMore && page.nextCursor ? page.nextCursor : undefined;
  } while (cursor);
  return items;
}
