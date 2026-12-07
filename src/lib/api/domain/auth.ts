/** Who the shopper is. */

export interface Customer {
  id: string;
  firstName: string;
  company: string;
  email: string;
}

export interface Session {
  customer: Customer;
}
