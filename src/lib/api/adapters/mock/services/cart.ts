/**
 * The mock's cart port: lines live in mock state and are priced through the context,
 * so the UI never computes a total.
 */
import { ApiError } from '../../../domain';
import type { CartPort } from '../../../ports/cart';
import { lineKey, type MockContext } from '../context';
import { LATENCY, wait } from '../latency';
import { mutate, readState } from '../state/storage';

export const cartService = ({ toCart, addToState }: MockContext): CartPort => ({
  async get() {
    return toCart(readState());
  },
  async addLines(lines) {
    await wait(LATENCY.write);
    return mutate((state) => {
      addToState(state, lines);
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
