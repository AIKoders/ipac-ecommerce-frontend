/**
 * The Kart adapter's orders port: places and reads orders over Kart's store
 * routes, mapped into the domain model.
 */
import type { Order } from '../../../domain';
import type { OrdersPort } from '../../../ports/orders';
import { adapt, snakeize } from '../mappers/legacy';
import { ROUTES } from '../routes';
import type { KartContext } from '../context';

export const ordersService = ({ kart, cartId, clearCartRef }: KartContext): OrdersPort => ({
  async placeOrder(input) {
    const { idempotencyKey, ...body } = input;
    const checkout = await kart.request<{ id: string }>(ROUTES.cartCheckout(await cartId()), { method: 'POST', body: snakeize(body), idempotencyKey: `${idempotencyKey}:checkout` });
    const order = adapt.resource<Order>(await kart.request(ROUTES.checkoutComplete(checkout.id), { method: 'POST', idempotencyKey }));
    clearCartRef();
    return order;
  },
  getOrder: async (number) => adapt.resource<Order>(await kart.request(ROUTES.order(number))),
});
