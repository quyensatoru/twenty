import { describe, expect, it } from 'vitest';

import {
  classifyOutreachEmails,
  type OutreachEmail,
  type OutreachEmailDirection,
  summarizeOutreachEmails,
} from '../classify-outreach-emails';

const email = (
  day: number,
  direction: OutreachEmailDirection,
): OutreachEmail => ({
  id: `email-${day}`,
  messageId: `message-${day}`,
  threadId: 'thread',
  sentAt: `2026-12-${String(day).padStart(2, '0')}T02:00:00.000Z`,
  direction,
  subject: 'Hello',
  contactEmail: 'jo@acme.com',
});

const describeKinds = (emails: OutreachEmail[]) =>
  classifyOutreachEmails(emails).map(({ kind, followUpNumber }) =>
    followUpNumber === null ? kind : `${kind} ${followUpNumber}`,
  );

describe('classifyOutreachEmails', () => {
  it('numbers follow-ups until the contact replies', () => {
    expect(
      describeKinds([
        email(1, 'OUTGOING'),
        email(3, 'OUTGOING'),
        email(5, 'OUTGOING'),
        email(6, 'INCOMING'),
        email(7, 'OUTGOING'),
      ]),
    ).toEqual([
      'FIRST_CONTACT',
      'FOLLOW_UP 1',
      'FOLLOW_UP 2',
      'REPLY',
      'OUR_ANSWER',
    ]);
  });

  it('orders by date, not by the order emails were synced in', () => {
    expect(describeKinds([email(5, 'OUTGOING'), email(1, 'OUTGOING')])).toEqual(
      ['FIRST_CONTACT', 'FOLLOW_UP 1'],
    );
  });

  it('does not call it a reply when the contact wrote first', () => {
    expect(describeKinds([email(1, 'INCOMING'), email(2, 'OUTGOING')])).toEqual(
      ['INBOUND', 'OUR_ANSWER'],
    );
  });

  it('keeps counting follow-ups after a bounce', () => {
    expect(
      describeKinds([
        email(1, 'OUTGOING'),
        email(2, 'BOUNCE'),
        email(3, 'OUTGOING'),
      ]),
    ).toEqual(['FIRST_CONTACT', 'BOUNCE', 'FOLLOW_UP 1']);
  });
});

describe('summarizeOutreachEmails', () => {
  it('counts sent emails and keeps the last dates', () => {
    expect(
      summarizeOutreachEmails(
        classifyOutreachEmails([
          email(1, 'OUTGOING'),
          email(2, 'OUTGOING'),
          email(4, 'INCOMING'),
        ]),
      ),
    ).toEqual({
      emailsSent: 2,
      lastEmailedAt: '2026-12-02T02:00:00.000Z',
      hasReplied: true,
      lastRepliedAt: '2026-12-04T02:00:00.000Z',
      hasBounced: false,
    });
  });

  it('flags a bounce only while nothing got through after it', () => {
    const bounced = [email(1, 'OUTGOING'), email(2, 'BOUNCE')];

    expect(
      summarizeOutreachEmails(classifyOutreachEmails(bounced)).hasBounced,
    ).toBe(true);
    expect(
      summarizeOutreachEmails(
        classifyOutreachEmails([...bounced, email(3, 'OUTGOING')]),
      ).hasBounced,
    ).toBe(false);
  });
});
