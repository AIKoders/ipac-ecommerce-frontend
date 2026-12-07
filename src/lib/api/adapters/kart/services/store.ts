/**
 * The Kart adapter's store port: the channel's public info from Kart.
 */
import type { StorePort } from '../../../ports/store';
import type { KartContext } from '../context';
import { toSettings } from '../mappers/store';
import { ROUTES } from '../routes';
import type { KartChannel } from '../types/store';

export const storeService = ({ kart }: Pick<KartContext, 'kart'>): StorePort => ({
  getSettings: async () => toSettings(await kart.request<KartChannel>(ROUTES.settings)),
});
