/**
 * Which cart a call talks to, following KART-337: a guest has a cart token
 * (`X-Cart-Token`); once signed in the cart is the shopper's own, reached with
 * the Bearer at `/carts/mine`, and the guest token is gone (Kart answers 404 for
 * a token whose cart was adopted). The reference is memory only: a cart token
 * is a credential and never goes into JS storage. Persisting it across page
 * loads is the guest-cart cookie's job, in the phase that wires the cart.
 */
import { ApiError } from '../../../domain';

export interface CartRef {
  id: string;
  token: string;
}

export type CartRoute = { kind: 'mine' } | { kind: 'guest'; id: string } | { kind: 'create-on-add' };

export function cartRoute(signedIn: boolean, ref: CartRef | null): CartRoute {
  if (signedIn) return { kind: 'mine' };
  return ref ? { kind: 'guest', id: ref.id } : { kind: 'create-on-add' };
}

export interface CartRefStore {
  get(): CartRef | null;
  set(ref: CartRef): void;
  /** After sign-in, sign-out, a failed refresh, or a guest cart that no longer exists. */
  drop(): void;
  /** The `X-Cart-Token` value: never sent by a signed-in shopper, whatever lingers. */
  token(signedIn: boolean): string | null;
}

export function createCartRef(): CartRefStore {
  let ref: CartRef | null = null;
  return {
    get: () => ref,
    set: (next) => void (ref = next),
    drop: () => void (ref = null),
    token: (signedIn) => (signedIn ? null : (ref?.token ?? null)),
  };
}

const isNotFound = (error: unknown): boolean => error instanceof ApiError && error.status === 404;

/**
 * Reads the current cart. A missing cart is not an error to show: it is an
 * empty one, and a guest cart that Kart no longer knows (expired, or adopted
 * by a sign-in elsewhere) is forgotten on the way.
 */
export async function readCart<T>(args: {
  signedIn: boolean;
  ref: CartRefStore;
  mine(): Promise<T>;
  guest(id: string): Promise<T>;
  empty(): T;
}): Promise<T> {
  const route = cartRoute(args.signedIn, args.ref.get());
  if (route.kind === 'create-on-add') return args.empty();
  try {
    return route.kind === 'mine' ? await args.mine() : await args.guest(route.id);
  } catch (error) {
    if (!isNotFound(error)) throw error;
    if (route.kind === 'guest') args.ref.drop();
    return args.empty();
  }
}
