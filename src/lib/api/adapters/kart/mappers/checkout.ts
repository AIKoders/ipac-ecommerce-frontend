/**
 * The channel's delivery promo into `DeliveryPolicy`. Kart has no source for
 * the free-delivery threshold yet (the wire field is always null), so the
 * policy honestly says there is none and the storefront shows no promo.
 */
import type { DeliveryPolicy } from '../../../domain';
import type { KartChannel } from '../types/store';

export const toDeliveryPolicy = (_channel: KartChannel): DeliveryPolicy => ({ freeDeliveryThreshold: null });
