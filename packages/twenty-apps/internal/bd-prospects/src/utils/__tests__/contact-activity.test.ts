import { describe, expect, it } from 'vitest';

import { type ActivityEntry } from '../bd-contact';
import { getTrailEntries, sortActivity } from '../contact-activity';

const now = new Date('2026-12-30T00:00:00.000Z');
const message = (id: string, at: string | null): ActivityEntry => ({
  type: 'message',
  id,
  at,
  channel: 'EMAIL',
  kind: 'FOLLOW_UP',
  followUpNumber: 1,
  subject: '',
});
const call = (id: string, at: string, status: 'SCHEDULED' | 'CANCELLED') =>
  ({
    type: 'call',
    id,
    at,
    status,
    title: '',
    summary: '',
    nextStep: '',
  }) satisfies ActivityEntry;

describe('contact activity', () => {
  it('lists the newest first and undated entries last', () => {
    expect(
      sortActivity([
        message('undated', null),
        message('old', '2026-12-01T00:00:00.000Z'),
        message('new', '2026-12-20T00:00:00.000Z'),
      ]).map(({ id }) => id),
    ).toEqual(['new', 'old', 'undated']);
  });

  it('keeps future and cancelled calls out of the past steps', () => {
    expect(
      getTrailEntries(
        [
          call('future', '2026-12-31T00:00:00.000Z', 'SCHEDULED'),
          call('missed', '2026-12-29T00:00:00.000Z', 'SCHEDULED'),
          call('cancelled', '2026-12-28T00:00:00.000Z', 'CANCELLED'),
          message('mail', '2026-12-01T00:00:00.000Z'),
        ],
        now,
      ).map(({ id }) => id),
    ).toEqual(['mail', 'missed']);
  });
});
