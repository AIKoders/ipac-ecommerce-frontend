/**
 * The Kart adapter's orders port: places and reads orders, and lists the
 * shopper's history and subscriptions, over Kart's store routes, mapped into
 * the domain model. History and subscriptions are legacy adapters until the
 * orders leg is recorded.
 */
import type { Order, Subscription } from '../../../domain';
import type { OrdersPort } from '../../../ports/orders';
import { adapt, snakeize } from '../mappers/legacy';
import { ROUTES } from '../routes';
import type { KartContext } from '../context';
import type { KartList } from '../transport/client';

export const ordersService = ({ kart, cartId, clearCartRef }: KartContext): OrdersPort => ({
  async placeOrder(input) {
    const { idempotencyKey, ...body } = input;
    const checkout = await kart.request<{ id: string }>(ROUTES.cartCheckout(await cartId()), { method: 'POST', body: snakeize(body), idempotencyKey: `${idempotencyKey}:checkout` });
    const order = adapt.resource<Order>(await kart.request(ROUTES.checkoutComplete(checkout.id), { method: 'POST', idempotencyKey }));
    clearCartRef();
    return order;
  },
  // Kart has no recurring offer until the subscriptions phase.
  getRecurringPolicy: async () => null,
  getOrder: async (number) => adapt.resource<Order>(await kart.request(ROUTES.order(number))),
  listOrders: async (filter) => adapt.page<Order>(await kart.request<KartList<unknown>>(ROUTES.orders, { query: { status: filter?.status, sort: '-placed_at' } })).items,
  listSubscriptions: async () => adapt.page<Subscription>(await kart.request<KartList<unknown>>(ROUTES.subscriptions)).items,
  createSubscriptionFromOrder: async (orderId) => adapt.resource<Subscription>(await kart.request(ROUTES.subscriptions, { method: 'POST', body: { order_id: orderId } })),
  updateSubscription: async (id, patch) => adapt.resource<Subscription>(await kart.request(ROUTES.subscription(id), { method: 'PATCH', body: snakeize(patch) })),
  skipNextDelivery: async (id) => adapt.resource<Subscription>(await kart.request(ROUTES.subscriptionSkip(id), { method: 'POST' })),
  cancelSubscription: (id) => kart.request<void>(ROUTES.subscription(id), { method: 'DELETE' }),
});
