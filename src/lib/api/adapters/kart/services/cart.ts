/**
 * The Kart adapter's cart port: reads and changes the cart over Kart's store
 * routes; Kart prices it, the adapter only maps the result.
 */
import type { CartPort } from '../../../ports/cart';
import type { Cart } from '../../../domain';
import { adapt, snakeize } from '../mappers/legacy';
import { ROUTES } from '../routes';
import type { KartContext } from '../context';

export const cartService = ({ kart, cartId }: KartContext): CartPort => ({
  get: async () => adapt.resource<Cart>(await kart.request(ROUTES.cart(await cartId()))),
  async addLines(lines) {
    const id = await cartId();
    return adapt.resource<Cart>(await kart.request(ROUTES.cartLines(id), { method: 'POST', body: { lines: snakeize(lines) } }));
  },
  async setQuantity(lineId, quantity) {
    const id = await cartId();
    return adapt.resource<Cart>(await kart.request(ROUTES.cartLine(id, lineId), quantity > 0 ? { method: 'PATCH', body: { quantity } } : { method: 'DELETE' }));
  },
  async setFulfillment(method) {
    const id = await cartId();
    return adapt.resource<Cart>(await kart.request(ROUTES.cart(id), { method: 'PATCH', body: { fulfillment_method: method } }));
  },
});
