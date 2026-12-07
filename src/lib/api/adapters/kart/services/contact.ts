/**
 * The Kart adapter's contact port: sends the contact form to Kart.
 */
import type { ContactPort } from '../../../ports/contact';
import { snakeize } from '../mappers/legacy';
import { ROUTES } from '../routes';
import type { KartContext } from '../context';

export const contactService = ({ kart }: KartContext): ContactPort => ({
  submit: (input) => kart.request<void>(ROUTES.contact, { method: 'POST', body: snakeize(input) }),
});
