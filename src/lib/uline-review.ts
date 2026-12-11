/**
 * TEMPORARY: delete with the /uline-review page once the owner has finished.
 * The page is a staging-only tool: the guard is explicit (not left to missing
 * env vars) so that merging dev into main never exposes it, nor its data.
 */

/** Supabase project the review answers live in; the only extra origin the page may reach. */
export const REVIEW_SUPABASE_ORIGIN = 'https://vognaadnrefgmxifaboj.supabase.co';

/** Production is the only indexable environment (PUBLIC_INDEXABLE=true); the page is closed there. */
export const reviewPageEnabled = (indexable: boolean): boolean => !indexable;
