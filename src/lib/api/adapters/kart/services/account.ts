import type { StorefrontApi } from '../../../contracts';
import type { AccountOverview, BillingProfile, Cart, Invoice, Order, Subscription } from '../../../domain';
import { adapt, snakeize } from '../mappers/legacy';
import { ROUTES } from '../routes';
import type { KartContext } from '../state';
import type { KartList } from '../transport/client';

export const accountService = ({ kart, cartId }: KartContext): StorefrontApi['account'] => ({
  getOverview: async () => adapt.resource<AccountOverview>(await kart.request(ROUTES.overview)),
  listOrders: async (filter) => adapt.page<Order>(await kart.request<KartList<unknown>>(ROUTES.orders, { query: { status: filter?.status, sort: '-placed_at' } })).items,
  getOrder: async (number) => adapt.resource<Order>(await kart.request(ROUTES.order(number))),
  reorder: async (orderId) => adapt.resource<Cart>(await kart.request(ROUTES.reorder(orderId), { method: 'POST', body: { cart_id: await cartId() } })),
  listSubscriptions: async () => adapt.page<Subscription>(await kart.request<KartList<unknown>>(ROUTES.subscriptions)).items,
  createSubscriptionFromOrder: async (orderId) => adapt.resource<Subscription>(await kart.request(ROUTES.subscriptions, { method: 'POST', body: { order_id: orderId } })),
  updateSubscription: async (id, patch) => adapt.resource<Subscription>(await kart.request(ROUTES.subscription(id), { method: 'PATCH', body: snakeize(patch) })),
  skipNextDelivery: async (id) => adapt.resource<Subscription>(await kart.request(ROUTES.subscriptionSkip(id), { method: 'POST' })),
  cancelSubscription: (id) => kart.request<void>(ROUTES.subscription(id), { method: 'DELETE' }),
  listInvoices: async () => adapt.page<Invoice>(await kart.request<KartList<unknown>>(ROUTES.invoices)).items,
  getBilling: async () => adapt.resource<BillingProfile>(await kart.request(ROUTES.billing)),
});
