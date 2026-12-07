/** Channel-level settings and the shapes that belong to the business itself. */

export interface Address {
  line1: string;
  line2?: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
}

/** Channel-level identity every page may need. Contact fields are null until the business fills them in. The delivery threshold and the recurring policy live on the checkout and orders ports. */
export interface StoreSettings {
  name: string;
  legalName: string;
  currency: string;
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
