/**
 * The Kart adapter's checkout port: the options Kart offers at checkout,
 * mapped into the domain model.
 */
import type { CheckoutPort } from '../../../ports/checkout';
import type { CheckoutOptions } from '../../../domain';
import { adapt } from '../mappers/legacy';
import { toDeliveryPolicy } from '../mappers/checkout';
import { ROUTES } from '../routes';
import type { KartContext } from '../context';

export const checkoutService = ({ kart, cartId, channel }: KartContext): CheckoutPort => ({
  getOptions: async () => adapt.resource<CheckoutOptions>(await kart.request(ROUTES.checkoutOptions(await cartId()))),
  getDeliveryPolicy: async () => toDeliveryPolicy(await channel()),
});
