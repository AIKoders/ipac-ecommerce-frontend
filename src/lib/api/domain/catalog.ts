import type { Media, Money } from './common';

/** Catalog: categories, products, variants and the query a listing takes. */

export interface CategoryRef {
  id: string;
  handle: string;
  name: string;
}

export interface Category extends CategoryRef {
  description: string;
  image: Media;
  productCount: number;
}

export type ProductBadge = 'best_seller' | 'popular';

export interface Rating {
  average: number;
  count: number;
}

/** A volume price: `price` applies from `minQuantity` units up. Sorted by `minQuantity`, the first tier starts at 1. */
export interface PriceTier {
  minQuantity: number;
  price: Money;
}

export interface Variant {
  id: string;
  sku: string;
  /** "12 × 12 × 12 in"; null when the product has a single variant. */
  title: string | null;
  price: Money;
  priceTiers: PriceTier[];
  available: boolean;
}

/** What a card, a cart recommendation or a search hit needs. */
export interface ProductSummary {
  id: string;
  handle: string;
  title: string;
  summary: string;
  sku: string;
  /** How it is sold: "Bundle of 25", "Case of 500". */
  unitLabel: string;
  category: CategoryRef;
  image: Media;
  badge: ProductBadge | null;
  rating: Rating;
  /** Price of the default variant at quantity 1. */
  price: Money;
  /** The lowest volume price of the default variant. */
  bulkPrice: Money;
  defaultVariantId: string;
}

export interface Specification {
  label: string;
  value: string;
}

export interface Product extends ProductSummary {
  features: string[];
  specifications: Specification[];
  /** Name of the option the variants differ by ("Size"); null for single-variant products. */
  optionName: string | null;
  variants: Variant[];
  frequentlyBoughtWith: ProductSummary[];
  related: ProductSummary[];
}

export type ProductSort = 'featured' | 'price_asc' | 'price_desc' | 'top_rated';

export interface ProductQuery {
  /** Category handle. */
  category?: string;
  /** Free-text search. */
  q?: string;
  /** Price bounds of the default variant, in minor units, both inclusive. */
  priceMin?: number;
  priceMax?: number;
  sort?: ProductSort;
  /** Only products flagged as featured (the home page's "most reordered"). */
  featured?: boolean;
  handles?: string[];
  limit?: number;
  cursor?: string;
}
