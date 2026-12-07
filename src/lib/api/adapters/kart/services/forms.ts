import type { StorefrontApi } from '../../../contracts';
import { snakeize } from '../mappers/legacy';
import { ROUTES } from '../routes';
import type { KartContext } from '../state';

export const formsService = ({ kart }: KartContext): StorefrontApi['forms'] => ({
  submitContact: (input) => kart.request<void>(ROUTES.contact, { method: 'POST', body: snakeize(input) }),
  subscribeNewsletter: (email) => kart.request<void>(ROUTES.newsletter, { method: 'POST', body: { email } }),
});
