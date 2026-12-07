/**
 * The mock's orders port: turns the cart into a placed order kept in mock
 * state, with the fulfillment dates a backend would set, and serves the
 * signed-in shopper's order history and subscriptions.
 *
 * Detached mode is for an account that lives on Kart while orders stay mock:
 * the mock then owns no customer, so history and subscriptions are empty, the
 * email typed (or taken from the session by the checkout) is the order's, no
 * customer or subscription is written, and no recurring offer is made (a
 * schedule nobody could manage). Whatever sample customer an earlier mock
 * sign-in left in storage is ignored.
 */
import { addDays, nextBusinessDay } from '@/lib/format';
import { ApiError } from '../../../domain';
import type { OrdersPort } from '../../../ports/orders';
import { DAY, EMAIL, daysFromNow, type MockContext } from '../context';
import { LATENCY, wait } from '../latency';
import { totalsFor } from '../rules/fulfillment';
import { mutate, randomId, readState, type StoredLine, type StoredOrder, type StoredSubscription } from '../state/storage';

export const ordersService = ({ catalog, priceLines, toOrder, toSubscription, requireCustomer, findOrder, findSubscription, stripRecurring }: MockContext, { detached = false }: { detached?: boolean } = {}): OrdersPort => ({
  async placeOrder(input) {
    await wait(LATENCY.order);
    return mutate((state) => {
      if (!state.cart.length) throw new ApiError({ code: 'conflict', status: 409, message: 'The cart is empty.' });
      const email = (detached ? undefined : state.customer?.email) ?? input.email?.trim() ?? '';
      if (!EMAIL.test(email)) throw ApiError.invalid([{ field: 'email', code: 'email', message: 'Enter a valid email address.' }]);

      if (detached) stripRecurring(state);
      state.fulfillmentMethod = input.fulfillmentMethod;
      const lines = state.cart.map((line) => ({ ...line }));
      const { raw } = totalsFor(priceLines(lines), input.fulfillmentMethod);
      const guest = detached || !state.customer;
      const stored: StoredOrder = {
        id: randomId('ord'),
        number: `IP-${48_300 + state.orders.length * 37 + Math.floor(Math.random() * 30)}`,
        placedAt: new Date().toISOString(),
        status: 'open',
        paymentStatus: input.payment.method === 'net_terms' ? 'on_terms' : 'pending',
        method: input.fulfillmentMethod,
        fulfillmentStatus: 'in_progress',
        estimatedDate: input.fulfillmentMethod === 'shipping' ? addDays(new Date(), 5).toISOString() : nextBusinessDay().toISOString(),
        lines,
        totals: raw,
        email,
        guest,
      };
      state.orders.unshift(stored);

      const bySchedule = new Map<number, StoredLine[]>();
      for (const line of detached ? [] : lines) {
        if (line.intervalWeeks) bySchedule.set(line.intervalWeeks, [...(bySchedule.get(line.intervalWeeks) ?? []), line]);
      }
      for (const [intervalWeeks, scheduled] of bySchedule) {
        state.subscriptions.unshift({
          id: randomId('sub'),
          number: `R-${702 + state.subscriptions.length}`,
          status: 'active',
          intervalWeeks,
          nextDeliveryAt: daysFromNow(intervalWeeks * 7),
          lines: scheduled,
        });
      }
      // A recurring delivery needs somewhere to be managed from: the guest's email becomes an account.
      if (guest && bySchedule.size > 0) state.customer = { id: randomId('cus'), firstName: '', company: input.shipTo.company?.trim() ?? '', email };

      state.cart = [];
      return toOrder(stored);
    });
  },

  async getOrder(number) {
    await wait(LATENCY.read);
    // Guests can open the order they just placed; the number is the capability, as in an emailed receipt link.
    return toOrder(findOrder(readState(), number));
  },

  async getRecurringPolicy() {
    return detached ? null : catalog.recurringPolicy();
  },

  async listOrders(filter) {
    await wait(LATENCY.read);
    if (detached) return [];
    const state = readState();
    requireCustomer(state);
    return state.orders.filter((order) => !filter?.status || order.status === filter.status).map(toOrder);
  },

  async listSubscriptions() {
    await wait(LATENCY.read);
    if (detached) return [];
    const state = readState();
    requireCustomer(state);
    return state.subscriptions.map(toSubscription);
  },

  async createSubscriptionFromOrder(orderId) {
    await wait(LATENCY.write);
    if (detached) throw ApiError.notFound('Subscription');
    return mutate((state) => {
      requireCustomer(state);
      const order = findOrder(state, orderId);
      const intervalWeeks = catalog.recurringPolicy().defaultIntervalWeeks;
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
    if (detached) throw ApiError.notFound('Subscription');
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
    if (detached) throw ApiError.notFound('Subscription');
    return mutate((state) => {
      requireCustomer(state);
      const subscription = findSubscription(state, id);
      subscription.nextDeliveryAt = new Date(Date.parse(subscription.nextDeliveryAt) + subscription.intervalWeeks * 7 * DAY).toISOString();
      return toSubscription(subscription);
    });
  },

  async cancelSubscription(id) {
    await wait(LATENCY.write);
    if (detached) throw ApiError.notFound('Subscription');
    mutate((state) => {
      requireCustomer(state);
      state.subscriptions = state.subscriptions.filter((subscription) => subscription.id !== id);
    });
  },
});
