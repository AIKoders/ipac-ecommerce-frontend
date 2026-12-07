/**
 * The Kart adapter's store port: the channel's public info from Kart.
 */
import type { StorePort } from '../../../ports/store';
import type { KartContext } from '../context';
import { toSettings } from '../mappers/store';

export const storeService = ({ channel }: Pick<KartContext, 'channel'>): StorePort => ({
  getSettings: async () => toSettings(await channel()),
});
