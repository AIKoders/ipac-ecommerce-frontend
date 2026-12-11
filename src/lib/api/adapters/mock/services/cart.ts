/**
 * The mock's cart port: lines live in mock state and are priced through the context,
 * so the UI never computes a total.
 */
import { ApiError } from '../../../domain';
import type { CartPort } from '../../../ports/cart';
import { lineKey, type MockContext } from '../context';
import { LATENCY, wait } from '../latency';
import { mutate, readState } from '../state/storage';

export const cartService = ({ toCart, addToState, stripRecurring }: MockContext, { detached = false }: { detached?: boolean } = {}): CartPort => ({
  async get() {
    // Detached: stale recurring lines are rewritten in storage, so placing the order sees them as one-time too.
    return detached ? mutate((state) => (stripRecurring(state), toCart(state))) : toCart(readState());
  },
  async addLines(lines) {
    await wait(LATENCY.write);
    return mutate((state) => {
      addToState(state, detached ? lines.map((line) => ({ ...line, intervalWeeks: null })) : lines);
      if (detached) stripRecurring(state);
      return toCart(state);
    });
  },
  async setQuantity(lineId, quantity) {
    await wait(LATENCY.write);
    return mutate((state) => {
      const line = state.cart.find((candidate) => lineKey(candidate) === lineId);
      if (!line) throw ApiError.notFound('Cart line');
      line.quantity = Math.max(0, Math.floor(quantity));
      state.cart = state.cart.filter((candidate) => candidate.quantity > 0);
      return toCart(state);
    });
  },
  async setFulfillment(method) {
    await wait(LATENCY.write);
    return mutate((state) => {
      state.fulfillmentMethod = method;
      return toCart(state);
    });
  },
});
