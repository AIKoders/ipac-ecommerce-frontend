import type { StorefrontApi } from '../../../contracts';
import type { CheckoutOptions, Order } from '../../../domain';
import { adapt, snakeize } from '../mappers/legacy';
import { ROUTES } from '../routes';
import type { KartContext } from '../state';

export const checkoutService = ({ kart, cartId, clearCartRef }: KartContext): StorefrontApi['checkout'] => ({
  getOptions: async () => adapt.resource<CheckoutOptions>(await kart.request(ROUTES.checkoutOptions(await cartId()))),
  async placeOrder(input) {
    const { idempotencyKey, ...body } = input;
    const checkout = await kart.request<{ id: string }>(ROUTES.cartCheckout(await cartId()), { method: 'POST', body: snakeize(body), idempotencyKey: `${idempotencyKey}:checkout` });
    const order = adapt.resource<Order>(await kart.request(ROUTES.checkoutComplete(checkout.id), { method: 'POST', idempotencyKey }));
    clearCartRef();
    return order;
  },
});
