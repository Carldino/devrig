/**
 * Pure IPv4 and CIDR subnet calculation helpers.
 * Zero React, Phaser, or DOM dependencies.
 */

const IPV4_OCTET_REGEX = /^(?:0|[1-9]\d{0,2})$/;

/**
 * Checks whether a string is a valid dotted-decimal IPv4 address (0.0.0.0 - 255.255.255.255).
 * Rejects leading zeros (e.g. "01"), whitespace, or out-of-range octets.
 */
export function isValidIp(ip: string): boolean {
  if (typeof ip !== 'string') return false;
  const parts = ip.split('.');
  if (parts.length !== 4) return false;

  for (const part of parts) {
    if (!IPV4_OCTET_REGEX.test(part)) {
      return false;
    }
    const num = Number(part);
    if (!Number.isInteger(num) || num < 0 || num > 255) {
      return false;
    }
  }
  return true;
}

/**
 * Converts a valid IPv4 string into an unsigned 32-bit integer.
 */
export function ipToInt(ip: string): number {
  if (!isValidIp(ip)) {
    throw new Error(`Invalid IPv4 address: "${ip}"`);
  }
  const [a, b, c, d] = ip.split('.').map(Number);
  return (((a << 24) | (b << 16) | (c << 8) | d) >>> 0);
}

/**
 * Converts an unsigned 32-bit integer back into a dotted-decimal IPv4 string.
 */
export function intToIp(value: number): string {
  const n = value >>> 0;
  return [
    (n >>> 24) & 0xff,
    (n >>> 16) & 0xff,
    (n >>> 8) & 0xff,
    n & 0xff,
  ].join('.');
}

/**
 * Validates that a dotted-decimal subnet mask consists of contiguous leading 1-bits
 * followed by trailing 0-bits (valid CIDR prefix /1 through /30 for host networks, or /31-/32).
 * Rejects 0.0.0.0 and non-contiguous bitmasks like 255.0.255.0.
 */
export function isValidSubnetMask(mask: string): boolean {
  if (!isValidIp(mask)) return false;
  const maskInt = ipToInt(mask);
  if (maskInt === 0 || maskInt === 0xffffffff) {
    return false;
  }
  // Invert the 32-bit mask; contiguous leading 1s become contiguous trailing 1s (2^k - 1)
  const inverted = (~maskInt) >>> 0;
  return ((inverted + 1) & inverted) === 0;
}

/**
 * Returns the CIDR prefix length (e.g. "255.255.255.0" -> 24) for a valid subnet mask.
 */
export function cidrFromMask(mask: string): number {
  if (!isValidSubnetMask(mask)) {
    throw new Error(`Invalid subnet mask: "${mask}"`);
  }
  let maskInt = ipToInt(mask);
  let bits = 0;
  while (maskInt !== 0) {
    bits += maskInt & 1;
    maskInt >>>= 1;
  }
  return bits;
}

/**
 * Computes the network address for an IP and subnet mask.
 */
export function getNetworkAddress(ip: string, mask: string): string {
  if (!isValidIp(ip)) {
    throw new Error(`Invalid IPv4 address: "${ip}"`);
  }
  if (!isValidSubnetMask(mask)) {
    throw new Error(`Invalid subnet mask: "${mask}"`);
  }
  return intToIp((ipToInt(ip) & ipToInt(mask)) >>> 0);
}

/**
 * Computes the broadcast address for an IP and subnet mask.
 */
export function getBroadcastAddress(ip: string, mask: string): string {
  const netInt = ipToInt(getNetworkAddress(ip, mask));
  const wildcard = (~ipToInt(mask)) >>> 0;
  return intToIp((netInt | wildcard) >>> 0);
}

/**
 * Returns true if two IPv4 addresses belong to the same subnet under the given mask.
 */
export function sameSubnet(ipA: string, ipB: string, mask: string): boolean {
  if (!isValidIp(ipA) || !isValidIp(ipB) || !isValidSubnetMask(mask)) {
    return false;
  }
  const maskInt = ipToInt(mask);
  return ((ipToInt(ipA) & maskInt) >>> 0) === ((ipToInt(ipB) & maskInt) >>> 0);
}

/**
 * Returns true for RFC 1918 private ranges, loopback, and link-local IPv4 ranges.
 */
export function isPrivateOrLocalIp(ip: string): boolean {
  if (!isValidIp(ip)) return false;
  const [a, b] = ip.split('.').map(Number);
  if (a === 10 || a === 127) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 169 && b === 254) return true;
  return false;
}
