/**
 * The Kart adapter's store port: channel-level settings from Kart.
 */
import type { StorePort } from '../../../ports/store';
import type { StoreSettings } from '../../../domain';
import { adapt } from '../mappers/legacy';
import { ROUTES } from '../routes';
import type { KartContext } from '../context';

export const storeService = ({ kart }: KartContext): StorePort => ({
  getSettings: async () => adapt.resource<StoreSettings>(await kart.request(ROUTES.settings)),
});
