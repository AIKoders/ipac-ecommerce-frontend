import type { StorePort } from '../../../ports/store';
import type { MockContext } from '../context';

export const storeService = ({ catalog }: MockContext): StorePort => ({
  getSettings: async () => catalog.settings(),
});
