/**
 * The Kart adapter's catalog port: products and categories over Kart's store
 * routes, mapped into the domain model.
 */
import type { CatalogPort } from '../../../ports/catalog';
import type { Category, Product, ProductQuery, ProductSummary } from '../../../domain';
import { adapt } from '../mappers/legacy';
import { ROUTES } from '../routes';
import type { KartContext } from '../context';
import type { KartList } from '../transport/client';
import { clampLimit, walk } from '../transport/pagination';

const SORT: Record<NonNullable<ProductQuery['sort']>, string | undefined> = {
  featured: undefined,
  price_asc: 'price',
  price_desc: '-price',
  top_rated: '-rating',
};

export const catalogService = ({ kart }: Pick<KartContext, 'kart'>): CatalogPort => ({
  listCategories: () =>
    walk((cursor) => kart.request<KartList<unknown>>(ROUTES.categories, { query: { limit: clampLimit(100), cursor } }).then((list) => adapt.page<Category>(list))),
  getCategory: async (handle) => adapt.resource<Category>(await kart.request(ROUTES.category(handle))),
  async listProducts(query = {}) {
    const searching = Boolean(query.q);
    return adapt.page<ProductSummary>(
      await kart.request<KartList<unknown>>(searching ? ROUTES.search : ROUTES.products, {
        query: {
          q: query.q,
          category: query.category,
          'price[gte]': query.priceMin,
          'price[lte]': query.priceMax,
          'handle[in]': query.handles?.join(','),
          featured: query.featured,
          sort: query.sort ? SORT[query.sort] : undefined,
          limit: clampLimit(query.limit ?? 50),
          cursor: query.cursor,
          count: true,
        },
      }),
    );
  },
  getProduct: async (handle) => adapt.resource<Product>(await kart.request(ROUTES.product(handle), { query: { expand: ['variants', 'media', 'related'] } })),
});
