import type { CheckoutPort } from '../../../ports/checkout';
import type { CheckoutOptions } from '../../../domain';
import { adapt } from '../mappers/legacy';
import { ROUTES } from '../routes';
import type { KartContext } from '../state';

export const checkoutService = ({ kart, cartId }: KartContext): CheckoutPort => ({
  getOptions: async () => adapt.resource<CheckoutOptions>(await kart.request(ROUTES.checkoutOptions(await cartId()))),
});
