import type { Locale } from '@/i18n';
import { unitAmount } from '@/lib/pricing';
import { ApiError } from '../../domain';
import type { AddLineInput, Cart, CartLine, Customer, FulfillmentStatus, Order, OrderLine, RestockSuggestion, Subscription } from '../../domain';
import { createCatalog, store } from './catalog-data';
import { money, totalsFor } from './rules/fulfillment';
import { randomId, type MockState, type StoredLine, type StoredOrder, type StoredSubscription } from './state/storage';

/**
 * The mock backend's shared helpers: pricing a stored line, turning stored
 * rows into domain objects, and the sample café's seed history. Services take
 * this context instead of closing over one giant factory, so each port reads
 * on its own. It holds no state: everything mutable lives in `state/storage`.
 */

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const DAY = 86_400_000;
/** How long a case is assumed to last, for the restock estimate. */
const SUPPLY_DAYS = 35;

const SAMPLE_CUSTOMER: Customer = { id: 'cus_01sample0cafe0bakery0alex00', firstName: 'Alex', company: 'Sample Café & Bakery', email: 'alex@samplecafe.com' };

export const lineKey = (line: Pick<StoredLine, 'variantId' | 'intervalWeeks'>) => `${line.variantId}:${line.intervalWeeks ?? 'once'}`;
export const daysFromNow = (days: number) => new Date(Date.now() + days * DAY).toISOString();

function build(locale: Locale) {
  const catalog = createCatalog(locale);

  // ---------------------------------------------------------------- pricing

  function priceLine(line: StoredLine): OrderLine | null {
    const found = catalog.findVariant(line.variantId);
    if (!found) return null;
    const unit = unitAmount(found.variant, line.quantity, line.intervalWeeks ? store.recurring.discountPercent : 0);
    return {
      productId: found.summary.id,
      variantId: line.variantId,
      handle: found.summary.handle,
      title: found.summary.title,
      variantTitle: found.variant.title,
      image: found.summary.image,
      quantity: line.quantity,
      unitPrice: money(unit),
      lineTotal: money(unit * line.quantity),
      intervalWeeks: line.intervalWeeks,
    };
  }

  const priceLines = (lines: StoredLine[]): OrderLine[] => lines.map(priceLine).filter((line): line is OrderLine => line !== null);

  // ------------------------------------------------------------------- cart

  function toCart(state: MockState): Cart {
    const priced = priceLines(state.cart);
    const { totals, raw } = totalsFor(priced, state.fulfillmentMethod);
    const lines: CartLine[] = priced.map((line) => ({
      ...line,
      id: lineKey(line),
      unitLabel: catalog.findVariant(line.variantId)?.summary.unitLabel ?? '',
    }));
    const threshold = store.freeDeliveryThreshold;
    return {
      id: state.cartId,
      lines,
      itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
      fulfillmentMethod: state.fulfillmentMethod,
      totals,
      freeDelivery: { threshold: money(threshold), remaining: money(Math.max(0, threshold - raw.subtotal)), progress: Math.min(1, raw.subtotal / threshold) },
      hasRecurring: lines.some((line) => line.intervalWeeks !== null),
    };
  }

  function addToState(state: MockState, lines: AddLineInput[]): void {
    for (const input of lines) {
      if (!catalog.findVariant(input.variantId)) throw ApiError.notFound(`Variant "${input.variantId}"`);
      const quantity = Math.max(1, Math.floor(input.quantity));
      const incoming: StoredLine = { variantId: input.variantId, quantity, intervalWeeks: input.intervalWeeks ?? null };
      const existing = state.cart.find((line) => lineKey(line) === lineKey(incoming));
      if (existing) existing.quantity += quantity;
      else state.cart.push(incoming);
    }
  }

  /**
   * Detached mode offers no recurring schedule, so every cart line is one-time.
   * Lines an earlier mock session left in storage are rewritten (and merged with
   * the one-time line of the same variant), so no discount or recurring flag survives.
   */
  function stripRecurring(state: MockState): void {
    if (state.cart.every((line) => line.intervalWeeks === null)) return;
    const merged: StoredLine[] = [];
    for (const line of state.cart) {
      const existing = merged.find((candidate) => candidate.variantId === line.variantId);
      if (existing) existing.quantity += line.quantity;
      else merged.push({ ...line, intervalWeeks: null });
    }
    state.cart = merged;
  }

  // ----------------------------------------------------------------- orders

  function toOrder(stored: StoredOrder): Order {
    const lines = priceLines(stored.lines);
    const totals = stored.totals
      ? { subtotal: money(stored.totals.subtotal), shipping: money(stored.totals.shipping), tax: money(stored.totals.tax), total: money(stored.totals.total) }
      : totalsFor(lines, 'pickup').totals;
    return {
      id: stored.id,
      number: stored.number,
      placedAt: stored.placedAt,
      status: stored.status,
      paymentStatus: stored.paymentStatus,
      fulfillment: { method: stored.method, status: stored.fulfillmentStatus, estimatedDate: stored.estimatedDate },
      lines,
      itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
      totals,
      email: stored.email,
      hasRecurring: stored.lines.some((line) => line.intervalWeeks !== null),
      guest: stored.guest,
    };
  }

  function toSubscription(stored: StoredSubscription): Subscription {
    const lines = priceLines(stored.lines);
    return {
      id: stored.id,
      number: stored.number,
      status: stored.status,
      intervalWeeks: stored.intervalWeeks,
      nextDeliveryAt: stored.status === 'active' ? stored.nextDeliveryAt : null,
      lines,
      perDelivery: money(lines.reduce((sum, line) => sum + line.lineTotal.amount, 0)),
    };
  }

  /** The order history and schedule of the sample café, relative to today. */
  function seed(state: MockState): void {
    if (state.seeded) return;
    const once = (key: string, quantity: number): StoredLine => ({ variantId: catalog.variantIdOf(key), quantity, intervalWeeks: null });
    const order = (number: string, daysAgo: number, lines: StoredLine[], fulfillmentStatus: FulfillmentStatus): StoredOrder => ({
      id: randomId('ord'),
      number,
      placedAt: daysFromNow(-daysAgo),
      status: fulfillmentStatus === 'delivered' ? 'completed' : 'open',
      paymentStatus: fulfillmentStatus === 'delivered' ? 'paid' : 'pending',
      method: 'local_delivery',
      fulfillmentStatus,
      estimatedDate: fulfillmentStatus === 'delivered' ? null : new Date().toISOString(),
      lines,
      totals: null,
      email: SAMPLE_CUSTOMER.email,
      guest: false,
    });
    state.orders.push(
      order('IP-48263', 1, [once('clamshell', 2), once('cups', 1), once('paper-bags', 1)], 'out_for_delivery'),
      order('IP-48127', 14, [once('cups', 2), once('takeout', 1), once('paper-bags', 1)], 'delivered'),
      order('IP-47902', 28, [once('box', 4), once('tape', 1), once('bubble-wrap', 2)], 'delivered'),
      order('IP-47655', 42, [once('gloves', 1), once('liners', 2), once('towels', 2)], 'delivered'),
    );
    state.subscriptions.push({
      id: randomId('sub'),
      number: 'R-641',
      status: 'active',
      intervalWeeks: 4,
      nextDeliveryAt: daysFromNow(9),
      lines: [
        { variantId: catalog.variantIdOf('cups'), quantity: 2, intervalWeeks: 4 },
        { variantId: catalog.variantIdOf('deli'), quantity: 1, intervalWeeks: 4 },
      ],
    });
    state.seeded = true;
  }

  function requireCustomer(state: MockState): Customer {
    if (!state.customer) throw ApiError.unauthenticated();
    return state.customer;
  }

  function findOrder(state: MockState, idOrNumber: string): StoredOrder {
    const order = state.orders.find((candidate) => candidate.id === idOrNumber || candidate.number === idOrNumber);
    if (!order) throw ApiError.notFound(`Order "${idOrNumber}"`);
    return order;
  }

  function findSubscription(state: MockState, id: string): StoredSubscription {
    const subscription = state.subscriptions.find((candidate) => candidate.id === id);
    if (!subscription) throw ApiError.notFound(`Subscription "${id}"`);
    return subscription;
  }

  function restockSuggestions(state: MockState): RestockSuggestion[] {
    const seen = new Set<string>();
    for (const subscription of state.subscriptions) {
      if (subscription.status === 'active') for (const line of subscription.lines) seen.add(line.variantId);
    }
    const suggestions: RestockSuggestion[] = [];
    for (const order of state.orders) {
      for (const line of order.lines) {
        if (seen.has(line.variantId)) continue;
        seen.add(line.variantId);
        const found = catalog.findVariant(line.variantId);
        if (!found) continue;
        const since = Math.max(0, Math.round((Date.now() - Date.parse(order.placedAt)) / DAY));
        const daysLeft = Math.max(0, SUPPLY_DAYS - since);
        suggestions.push({
          product: found.summary,
          daysLeft,
          percentLeft: Math.max(6, Math.round((daysLeft / SUPPLY_DAYS) * 100)),
          due: daysLeft <= 5,
          lastOrderedAt: order.placedAt,
        });
      }
    }
    return suggestions.sort((a, b) => a.daysLeft - b.daysLeft).slice(0, 5);
  }

  const orderTotal = (order: StoredOrder): number => toOrder(order).totals.total.amount;

  return {
    locale,
    catalog,
    priceLines,
    toCart,
    addToState,
    stripRecurring,
    toOrder,
    toSubscription,
    seed,
    requireCustomer,
    findOrder,
    findSubscription,
    restockSuggestions,
    orderTotal,
    sampleCustomer: SAMPLE_CUSTOMER,
  };
}

export type MockContext = ReturnType<typeof build>;

const contexts = new Map<Locale, MockContext>();

/** One context per locale: the catalog is read from fixtures once, not per API instance. */
export function createMockContext(locale: Locale): MockContext {
  let context = contexts.get(locale);
  if (!context) {
    context = build(locale);
    contexts.set(locale, context);
  }
  return context;
}
