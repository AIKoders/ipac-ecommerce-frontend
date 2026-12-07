import type { StorefrontApi } from '../../../contracts';
import type { StoreSettings } from '../../../domain';
import { adapt } from '../mappers/legacy';
import { ROUTES } from '../routes';
import type { KartContext } from '../state';

export const storeService = ({ kart }: KartContext): StorefrontApi['store'] => ({
  getSettings: async () => adapt.resource<StoreSettings>(await kart.request(ROUTES.settings)),
});
