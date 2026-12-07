import { BlockList, isIP } from 'node:net';

/**
 * The address a store server key declares in `X-Kart-Shopper-Ip` (KART-340 G1,
 * ADR 0060): the shopper's, not the storefront's, so Kart's per-IP limits tell
 * shoppers apart. Kart answers 400 `invalid_shopper_ip` to anything but ONE
 * public address, which would break a sign-in; so a value that is not one is
 * never sent (the auth routes also retry once without it if Kart still
 * refuses) and the header is left out (Kart then falls back to the connection
 * address, which only costs per-shopper precision).
 */

// Kart judges with Python 3.13's `ipaddress` (`is_global and not is_multicast`, app/core/api_key_auth.py): the same ranges are refused
// here so a header we send never earns a 400. Special-purpose blocks are refused whole, minus the holes the IANA registry marks global.
const NOT_PUBLIC = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) NOT_PUBLIC.addSubnet(net, prefix, 'ipv4');
for (const [net, prefix] of [
  ['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['2001:db8::', 32],
  // Teredo, benchmarking and ORCHID live inside 2001::/23; 6to4; documentation; discard-only; local-use NAT64.
  ['2001::', 23], ['2002::', 16], ['3fff::', 20], ['100::', 64], ['64:ff9b:1::', 48],
] as const) NOT_PUBLIC.addSubnet(net, prefix, 'ipv6');

// Addresses inside a refused block that Kart still accepts (globally reachable per IANA).
const GLOBAL_HOLES = new BlockList();
GLOBAL_HOLES.addAddress('192.0.0.9', 'ipv4');
GLOBAL_HOLES.addAddress('192.0.0.10', 'ipv4');
GLOBAL_HOLES.addAddress('2001:1::1', 'ipv6');
GLOBAL_HOLES.addAddress('2001:1::2', 'ipv6');
for (const [net, prefix] of [['2001:3::', 32], ['2001:4:112::', 48], ['2001:20::', 28], ['2001:30::', 28]] as const) GLOBAL_HOLES.addSubnet(net, prefix, 'ipv6');

const MAPPED = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i;

function isPublic(address: string): boolean {
  // A zone id, a port or brackets are not part of an address Kart accepts.
  if (/[%[\]]/.test(address)) return false;
  const kind = isIP(address);
  if (kind === 0) return false;
  const mapped = MAPPED.exec(address);
  if (mapped) return isPublic(mapped[1]!);
  const family = kind === 4 ? 'ipv4' : 'ipv6';
  return GLOBAL_HOLES.check(address, family) || !NOT_PUBLIC.check(address, family);
}

/** The first entry of `x-forwarded-for` (the client, as the platform's proxy saw it), else `x-real-ip`; null when it is not one public address. */
export function shopperIp(headers: Headers): string | null {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const candidate = forwarded || headers.get('x-real-ip')?.trim() || '';
  return candidate && isPublic(candidate) ? candidate : null;
}
