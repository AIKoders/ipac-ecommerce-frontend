/**
 * The mock's catalog port: reads products and categories from the fixtures,
 * with the simulated latency a network would add.
 */
import type { CatalogPort } from '../../../ports/catalog';
import type { MockContext } from '../context';
import { LATENCY, wait } from '../latency';

export const catalogService = ({ catalog }: MockContext): CatalogPort => ({
  listCategories: async () => catalog.categories(),
  getCategory: async (handle) => catalog.category(handle),
  async listProducts(query) {
    await wait(LATENCY.read);
    return catalog.listProducts(query);
  },
  getProduct: async (handle) => catalog.product(handle),
});
