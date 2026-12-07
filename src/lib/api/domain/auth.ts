/** Who the shopper is. */

export interface Customer {
  id: string;
  firstName: string;
  company: string | null;
  email: string;
}

export interface Session {
  customer: Customer;
}
