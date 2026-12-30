import { describe, expect, it } from 'vitest';

import { type CallEntry } from '../bd-contact';
import { getNextStep } from '../contact-next-step';
import {
  buildTestDeal,
  buildTestMerchant,
  buildTestPartner,
} from './build-test-contact';

const now = new Date(2026, 11, 30, 10);
const call = (overrides: Partial<CallEntry>): CallEntry => ({
  type: 'call',
  id: 'call-1',
  at: new Date(2026, 11, 31, 9).toISOString(),
  status: 'SCHEDULED',
  title: '',
  summary: '',
  nextStep: '',
  ...overrides,
});

describe('getNextStep', () => {
  it('asks for an answer when the last word is theirs', () => {
    const contact = buildTestPartner({
      lastEmailedAt: '2026-12-20T00:00:00.000Z',
      lastRepliedAt: '2026-12-29T00:00:00.000Z',
      nextFollowUpAt: '2026-12-28',
    });

    expect(getNextStep(contact, [], now)).toEqual({
      kind: 'ANSWER',
      dueDay: '2026-12-28',
      daysLate: 2,
    });
  });

  it('stops asking once the reply was answered outside Gmail', () => {
    const contact = buildTestPartner({
      lastRepliedAt: '2026-12-28T00:00:00.000Z',
      answeredAt: '2026-12-29T00:00:00.000Z',
    });

    expect(getNextStep(contact, [], now)?.kind).toBe('PLAN');
  });

  it('puts a bounced address before a planned call', () => {
    const contact = buildTestPartner({ hasBounced: true });

    expect(getNextStep(contact, [call({})], now)?.kind).toBe('FIX_EMAIL');
  });

  it('only counts calls that are still ahead', () => {
    const contact = buildTestPartner({ nextFollowUpAt: '2027-01-04' });

    expect(getNextStep(contact, [call({})], now)).toMatchObject({
      kind: 'CALL',
      dueDay: '2026-12-31',
    });
    expect(
      getNextStep(
        contact,
        [call({ at: new Date(2026, 11, 29).toISOString() })],
        now,
      ),
    ).toMatchObject({ kind: 'FOLLOW_UP', dueDay: '2027-01-04' });
  });

  it("follows a merchant's earliest open deal", () => {
    const contact = buildTestMerchant({
      deals: [
        buildTestDeal({ id: 'late', nextFollowUpAt: '2027-02-01' }),
        buildTestDeal({ id: 'soon', nextFollowUpAt: '2027-01-02' }),
        buildTestDeal({
          id: 'closed',
          stage: 'CONVERTED',
          nextFollowUpAt: '2026-12-01',
        }),
      ],
    });

    expect(getNextStep(contact, [], now)?.dueDay).toBe('2027-01-02');
  });

  it('leaves a closed contact alone', () => {
    expect(
      getNextStep(
        buildTestPartner({
          status: 'NOT_INTERESTED',
          lastRepliedAt: '2026-12-29T00:00:00.000Z',
        }),
        [],
        now,
      ),
    ).toBeNull();
  });
});
