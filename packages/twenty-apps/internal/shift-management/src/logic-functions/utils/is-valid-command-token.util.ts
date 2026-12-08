import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (value: string): Buffer =>
  createHash('sha256').update(value).digest();

// A blank configured token never matches, so a missing variable turns the
// command off rather than letting an empty token through. Hashing both sides
// gives timingSafeEqual equal-length buffers whatever was sent.
export const isValidCommandToken = (
  providedToken: unknown,
  expectedToken: string,
): boolean =>
  expectedToken !== '' &&
  typeof providedToken === 'string' &&
  timingSafeEqual(digest(providedToken), digest(expectedToken));
