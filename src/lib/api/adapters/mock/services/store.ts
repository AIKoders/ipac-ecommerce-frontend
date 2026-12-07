import type { StorefrontApi } from '../../../contracts';
import type { MockContext } from '../context';

export const storeService = ({ catalog }: MockContext): StorefrontApi['store'] => ({
  getSettings: async () => catalog.settings(),
});
