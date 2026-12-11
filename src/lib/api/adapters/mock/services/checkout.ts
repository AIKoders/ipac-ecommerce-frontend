/**
 * The mock's checkout port: the delivery and shipping options a backend would offer,
 * worked out from the fulfillment rules.
 */
import { nextBusinessDay } from '@/lib/format';
import type { FulfillmentMethod, ShippingOption } from '../../../domain';
import type { CheckoutPort } from '../../../ports/checkout';
import type { MockContext } from '../context';
import { money, shippingAmount } from '../rules/fulfillment';
import { readState } from '../state/storage';

/** Detached: billing terms are null on Kart, so net terms are not offered. */
export const checkoutService = ({ priceLines, catalog }: MockContext, { detached = false }: { detached?: boolean } = {}): CheckoutPort => ({
  async getOptions() {
    const state = readState();
    const subtotal = priceLines(state.cart).reduce((sum, line) => sum + line.lineTotal.amount, 0);
    const hasItems = state.cart.length > 0;
    const option = (method: FulfillmentMethod, estimatedDate: string | null): ShippingOption => ({ method, amount: money(shippingAmount(method, subtotal, hasItems)), estimatedDate });
    return {
      shipping: [option('local_delivery', nextBusinessDay().toISOString()), option('pickup', null), option('shipping', null)],
      payment: detached ? ['card'] : ['card', 'net_terms'],
    };
  },

  async getDeliveryPolicy() {
    return catalog.deliveryPolicy();
  },
});
