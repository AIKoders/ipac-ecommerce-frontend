/**
 * The mock's store port: channel-level settings from the store fixture.
 */
import type { StorePort } from '../../../ports/store';
import type { MockContext } from '../context';

export const storeService = ({ catalog }: MockContext): StorePort => ({
  getSettings: async () => catalog.settings(),
});
