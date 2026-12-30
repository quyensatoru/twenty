import { describe, expect, it } from 'vitest';

import { readOutreachMessage } from '../read-outreach-message';

const read = (
  direction: 'INCOMING' | 'OUTGOING',
  from: string,
  subject: string | null = 'Partnership',
) =>
  readOutreachMessage({
    id: 'message',
    subject,
    receivedAt: '2026-12-01T02:00:00.000Z',
    messageThreadId: 'thread',
    messageParticipants: {
      edges: [
        { node: { role: 'FROM', handle: from } },
        { node: { role: 'TO', handle: 'To@Acme.com' } },
        { node: { role: 'CC', handle: 'cc@acme.com' } },
      ],
    },
    messageChannelMessageAssociations: { edges: [{ node: { direction } }] },
  });

describe('readOutreachMessage', () => {
  it('takes the recipients of a sent email and the sender of a received one', () => {
    expect(read('OUTGOING', 'bd@us.com')).toMatchObject({
      direction: 'OUTGOING',
      contactEmails: ['to@acme.com'],
    });
    expect(read('INCOMING', 'Jo@Acme.com')).toMatchObject({
      direction: 'INCOMING',
      contactEmails: ['jo@acme.com'],
    });
  });

  it.each([
    'Automatic reply: Partnership',
    'Auto-reply: Partnership',
    'Out of Office until Monday',
    'Trả lời tự động: Partnership',
  ])('ignores the auto reply "%s"', (subject) => {
    expect(read('INCOMING', 'jo@acme.com', subject)).toBeNull();
  });

  it('keeps a real reply whose subject mentions automation', () => {
    expect(
      read('INCOMING', 'jo@acme.com', 'Re: Automatic discounts'),
    ).not.toBeNull();
  });

  it('recognises a bounce', () => {
    expect(
      read(
        'INCOMING',
        'mailer-daemon@googlemail.com',
        'Delivery Status Notification (Failure)',
      ),
    ).toMatchObject({ direction: 'BOUNCE', contactEmails: [] });
  });

  it('names a subject the mailbox owner does not share', () => {
    expect(
      read(
        'OUTGOING',
        'bd@us.com',
        'FIELD_RESTRICTED_ADDITIONAL_PERMISSIONS_REQUIRED',
      )?.subject,
    ).toBe('(subject not shared)');
  });
});
