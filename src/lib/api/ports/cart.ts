/**
 * The cart port: the shopper's lines and fulfillment method, priced by the backend.
 */
import type { AddLineInput, Cart, FulfillmentMethod } from '../domain';

export interface CartPort {
  get(): Promise<Cart>;
  /** Adds to the matching line (same variant and schedule) or creates one. */
  addLines(lines: AddLineInput[]): Promise<Cart>;
  /** A quantity of 0 removes the line. */
  setQuantity(lineId: string, quantity: number): Promise<Cart>;
  setFulfillment(method: FulfillmentMethod): Promise<Cart>;
}
