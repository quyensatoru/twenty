import { describe, expect, it } from 'vitest';

import { buildRestFilter, buildRestOrderBy } from '../build-rest-filter.util';

describe('buildRestFilter', () => {
  it('writes one condition without a conjunction, the value quoted', () => {
    expect(
      buildRestFilter({ createdAt: { gte: '2026-12-08T07:00:00.000Z' } }),
    ).toBe('createdAt[gte]:"2026-12-08T07:00:00.000Z"');
  });

  it('writes the cursor moment filter of the Crisp sync', () => {
    expect(
      buildRestFilter({
        and: [
          { createdAt: { gte: '2026-12-08T07:00:00.000Z' } },
          { createdAt: { lt: '2026-12-08T07:00:00.001Z' } },
          { id: { gt: 'message-9' } },
        ],
      }),
    ).toBe(
      'and(createdAt[gte]:"2026-12-08T07:00:00.000Z",createdAt[lt]:"2026-12-08T07:00:00.001Z",id[gt]:"message-9")',
    );
  });

  it('writes an id list, an ilike pattern and a nested or', () => {
    expect(
      buildRestFilter({
        and: [
          { conversationId: { in: ['a', 'b'] } },
          { text: { ilike: '%apps.shopify.com/%reviews/%' } },
          { or: [{ endedAt: { is: 'NULL' } }, { isAutomated: { eq: false } }] },
        ],
      }),
    ).toBe(
      'and(conversationId[in]:["a","b"],text[ilike]:"%apps.shopify.com/%reviews/%",or(endedAt[is]:NULL,isAutomated[eq]:false))',
    );
  });

  it('joins two fields of one object with and', () => {
    expect(
      buildRestFilter({ messageType: { eq: 'note' }, sentAt: { gte: 'x' } }),
    ).toBe('and(messageType[eq]:"note",sentAt[gte]:"x")');
  });

  it('refuses a value it cannot quote and an empty filter', () => {
    expect(() => buildRestFilter({ text: { eq: 'say "hi"' } })).toThrow();
    expect(() => buildRestFilter({})).toThrow();
    expect(() => buildRestFilter({ and: [] })).toThrow();
  });
});

describe('buildRestFilter list size', () => {
  it('takes 50 values and refuses a 51st, which could overflow the URL', () => {
    const values = (count: number) =>
      Array.from({ length: count }, (_, index) => `id-${index}`);

    expect(() => buildRestFilter({ id: { in: values(50) } })).not.toThrow();
    expect(() => buildRestFilter({ id: { in: values(51) } })).toThrow(
      /at most 50/,
    );
  });
});

describe('buildRestOrderBy', () => {
  it('writes each clause as field[Direction], in order', () => {
    expect(
      buildRestOrderBy([{ createdAt: 'AscNullsLast' }, { id: 'AscNullsLast' }]),
    ).toBe('createdAt[AscNullsLast],id[AscNullsLast]');
  });
});
