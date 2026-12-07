import type { Money } from './common';

/** Channel-level settings and the shapes that belong to the business itself. */

export interface Address {
  line1: string;
  line2?: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
}

export interface RecurringPolicy {
  discountPercent: number;
  intervalWeeks: number[];
  defaultIntervalWeeks: number;
}

/** Channel-level settings every page may need. Contact fields are null until the business fills them in. */
export interface StoreSettings {
  name: string;
  legalName: string;
  currency: string;
  serviceArea: string;
  freeDeliveryThreshold: Money;
  recurring: RecurringPolicy;
  contact: {
    phone: string | null;
    email: string | null;
    address: Address | null;
  };
  social: {
    facebook: string | null;
    instagram: string | null;
  };
}
