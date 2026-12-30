import { sha1, toHex } from './sha1';

export const computeUuidV5 = (namespace: string, name: string): string => {
  const namespaceBytes = Uint8Array.from(
    (namespace.replace(/-/g, '').match(/../g) ?? []).map((pair) =>
      parseInt(pair, 16),
    ),
  );
  const nameBytes = new TextEncoder().encode(name);
  const input = new Uint8Array(namespaceBytes.length + nameBytes.length);

  input.set(namespaceBytes);
  input.set(nameBytes, namespaceBytes.length);

  const bytes = sha1(input).slice(0, 16);

  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = toHex(bytes);

  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
};
