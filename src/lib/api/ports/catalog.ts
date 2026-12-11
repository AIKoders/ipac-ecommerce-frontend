import type { Category, Page, Product, ProductQuery, ProductSummary } from '../domain';

/** The browsable catalog. Also read while the site builds. */
export interface CatalogPort {
  listCategories(): Promise<Category[]>;
  getCategory(handle: string): Promise<Category>;
  listProducts(query?: ProductQuery): Promise<Page<ProductSummary>>;
  getProduct(handle: string): Promise<Product>;
}
