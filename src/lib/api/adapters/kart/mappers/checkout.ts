/**
 * The channel's delivery promo into `DeliveryPolicy`. Kart's threshold is an
 * integer in minor units (like all its money) in the channel's currency; it is
 * null today (no source yet), and null or 0 both mean no promo.
 */
import { deliveryPolicy, type DeliveryPolicy } from '../../../domain';
import type { KartChannel } from '../types/store';

export const toDeliveryPolicy = (channel: KartChannel): DeliveryPolicy =>
  deliveryPolicy(channel.free_delivery_threshold === null ? null : { amount: channel.free_delivery_threshold, currency: channel.currency });
