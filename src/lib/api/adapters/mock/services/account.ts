import { store } from '../catalog-data';
import type { AccountOverview, Invoice, NextDelivery } from '../../../domain';
import type { StorefrontApi } from '../../../contracts';
import { DAY, daysFromNow, type MockContext } from '../context';
import { LATENCY, wait } from '../latency';
import { money } from '../rules/fulfillment';
import { mutate, randomId, readState, type StoredSubscription } from '../state/storage';

export const accountService = (ctx: MockContext): StorefrontApi['account'] => {
  const { catalog, locale, toCart, addToState, toOrder, toSubscription, requireCustomer, findOrder, findSubscription, restockSuggestions, orderTotal } = ctx;
  return {
    async getOverview(): Promise<AccountOverview> {
      await wait(LATENCY.read);
      const state = readState();
      requireCustomer(state);
      const open = state.orders.find((order) => order.status === 'open');
      const nextSubscription = state.subscriptions.filter((subscription) => subscription.status === 'active').sort((a, b) => Date.parse(a.nextDeliveryAt) - Date.parse(b.nextDeliveryAt))[0];
      const next: NextDelivery | null = open
        ? { kind: 'order', order: toOrder(open) }
        : nextSubscription
          ? { kind: 'subscription', subscription: toSubscription(nextSubscription) }
          : null;
      const last = state.orders.find((order) => order.fulfillmentStatus === 'delivered') ?? state.orders[0];
      return {
        stats: {
          orderCount: state.orders.length,
          totalSpent: money(state.orders.reduce((sum, order) => sum + orderTotal(order), 0)),
          activeSubscriptions: state.subscriptions.filter((subscription) => subscription.status === 'active').length,
        },
        next,
        lastOrder: last ? toOrder(last) : null,
        restock: restockSuggestions(state),
        buyAgain: ['cups', 'takeout', 'box', 'tape', 'gloves', 'paper-bags'].map((key) => catalog.summaryByKey(key)),
      };
    },

    async listOrders(filter) {
      await wait(LATENCY.read);
      const state = readState();
      requireCustomer(state);
      return state.orders.filter((order) => !filter?.status || order.status === filter.status).map(toOrder);
    },

    async getOrder(number) {
      await wait(LATENCY.read);
      // Guests can open the order they just placed; the number is the capability, as in an emailed receipt link.
      return toOrder(findOrder(readState(), number));
    },

    async reorder(orderId) {
      await wait(LATENCY.write);
      return mutate((state) => {
        const order = findOrder(state, orderId);
        addToState(state, order.lines.map((line) => ({ variantId: line.variantId, quantity: line.quantity, intervalWeeks: null })));
        return toCart(state);
      });
    },

    async listSubscriptions() {
      await wait(LATENCY.read);
      const state = readState();
      requireCustomer(state);
      return state.subscriptions.map(toSubscription);
    },

    async createSubscriptionFromOrder(orderId) {
      await wait(LATENCY.write);
      return mutate((state) => {
        requireCustomer(state);
        const order = findOrder(state, orderId);
        const intervalWeeks = store.recurring.defaultIntervalWeeks;
        const subscription: StoredSubscription = {
          id: randomId('sub'),
          number: `R-${720 + state.subscriptions.length}`,
          status: 'active',
          intervalWeeks,
          nextDeliveryAt: daysFromNow(intervalWeeks * 7),
          lines: order.lines.map((line) => ({ ...line, intervalWeeks })),
        };
        state.subscriptions.unshift(subscription);
        return toSubscription(subscription);
      });
    },

    async updateSubscription(id, patch) {
      await wait(LATENCY.write);
      return mutate((state) => {
        requireCustomer(state);
        const subscription = findSubscription(state, id);
        if (patch.intervalWeeks) {
          subscription.intervalWeeks = patch.intervalWeeks;
          subscription.lines = subscription.lines.map((line) => ({ ...line, intervalWeeks: patch.intervalWeeks ?? line.intervalWeeks }));
        }
        if (patch.status) subscription.status = patch.status;
        return toSubscription(subscription);
      });
    },

    async skipNextDelivery(id) {
      await wait(LATENCY.write);
      return mutate((state) => {
        requireCustomer(state);
        const subscription = findSubscription(state, id);
        subscription.nextDeliveryAt = new Date(Date.parse(subscription.nextDeliveryAt) + subscription.intervalWeeks * 7 * DAY).toISOString();
        return toSubscription(subscription);
      });
    },

    async cancelSubscription(id) {
      await wait(LATENCY.write);
      mutate((state) => {
        requireCustomer(state);
        state.subscriptions = state.subscriptions.filter((subscription) => subscription.id !== id);
      });
    },

    async listInvoices(): Promise<Invoice[]> {
      await wait(LATENCY.read);
      const state = readState();
      requireCustomer(state);
      return state.orders.map((order) => ({
        id: `inv_${order.id}`,
        number: `INV-${order.number.replace('IP-', '')}`,
        orderNumber: order.number,
        issuedAt: order.placedAt,
        total: money(orderTotal(order)),
        status: order.fulfillmentStatus === 'delivered' ? 'paid' : 'due_on_delivery',
      }));
    },

    async getBilling() {
      await wait(LATENCY.read);
      requireCustomer(readState());
      return {
        card: { brand: 'visa', last4: '4242', expMonth: 8, expYear: 2029 },
        netTermsAvailable: true,
        addresses: [{ id: 'adr_01sample0main0location000000', label: locale === 'es' ? 'Sede principal' : 'Main location', isDefault: true, address: null, note: locale === 'es' ? 'Puerta trasera · entregas de 8am a 2pm' : 'Back door · deliveries 8am to 2pm' }],
      };
    },
  };
};
