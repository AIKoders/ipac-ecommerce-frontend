/**
 * The mock's account port: the signed-in shopper's overview, invoices,
 * restock suggestions and billing, derived from mock state.
 */
import type { AccountOverview, Invoice, NextDelivery } from '../../../domain';
import type { AccountPort } from '../../../ports/account';
import type { MockContext } from '../context';
import { LATENCY, wait } from '../latency';
import { money } from '../rules/fulfillment';
import { readState } from '../state/storage';

export const accountService = (ctx: MockContext): AccountPort => {
  const { catalog, locale, toOrder, toSubscription, requireCustomer, restockSuggestions, orderTotal } = ctx;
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
