import type { StorefrontApi } from '../../../contracts';
import type { MockContext } from '../context';
import { LATENCY, wait } from '../latency';

export const catalogService = ({ catalog }: MockContext): StorefrontApi['catalog'] => ({
  listCategories: async () => catalog.categories(),
  getCategory: async (handle) => catalog.category(handle),
  async listProducts(query) {
    await wait(LATENCY.read);
    return catalog.listProducts(query);
  },
  getProduct: async (handle) => catalog.product(handle),
});
