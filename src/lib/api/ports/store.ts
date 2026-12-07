import type { StoreSettings } from '../domain';

/** Channel-level settings every page may need. Also read while the site builds. */
export interface StorePort {
  getSettings(): Promise<StoreSettings>;
}
