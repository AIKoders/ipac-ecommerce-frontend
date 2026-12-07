/**
 * The mock's orders port: turns the cart into a placed order kept in mock
 * state, with the fulfillment dates a backend would set.
 */
import { addDays, nextBusinessDay } from '@/lib/format';
import { ApiError } from '../../../domain';
import type { OrdersPort } from '../../../ports/orders';
import { EMAIL, daysFromNow, type MockContext } from '../context';
import { LATENCY, wait } from '../latency';
import { totalsFor } from '../rules/fulfillment';
import { mutate, randomId, readState, type StoredLine, type StoredOrder } from '../state/storage';

export const ordersService = ({ priceLines, toOrder, findOrder }: MockContext): OrdersPort => ({
  async placeOrder(input) {
    await wait(LATENCY.order);
    return mutate((state) => {
      if (!state.cart.length) throw new ApiError({ code: 'conflict', status: 409, message: 'The cart is empty.' });
      const email = state.customer?.email ?? input.email?.trim() ?? '';
      if (!EMAIL.test(email)) throw ApiError.invalid([{ field: 'email', code: 'email', message: 'Enter a valid email address.' }]);

      state.fulfillmentMethod = input.fulfillmentMethod;
      const lines = state.cart.map((line) => ({ ...line }));
      const { raw } = totalsFor(priceLines(lines), input.fulfillmentMethod);
      const guest = !state.customer;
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
      for (const line of lines) {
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
});
