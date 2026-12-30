import { describe, expect, it, vi } from 'vitest';

import { type OutreachClient } from '../outreach-client';
import { type LogDraft, saveFollowUp, saveLog } from '../save-contact-changes';
import {
  buildTestDeal,
  buildTestMerchant,
  buildTestPartner,
} from './build-test-contact';

const now = new Date('2026-12-30T03:00:00.000Z');
const buildClient = () => {
  const mutation = vi.fn(
    async (_request: Record<string, unknown>) => ({}) as never,
  );

  return {
    mutation,
    client: { query: vi.fn(), mutation } as unknown as OutreachClient,
  };
};
const save = async (
  contact: Parameters<typeof saveLog>[0]['contact'],
  draft: LogDraft,
  followUp?: string | null,
) => {
  const { client, mutation } = buildClient();

  await saveLog({
    client,
    contact,
    draft,
    followUp,
    recordId: 'record-1',
    ownerId: 'member-1',
    now,
  });

  expect(mutation).toHaveBeenCalledTimes(1);

  return mutation.mock.calls[0][0];
};

describe('saveLog', () => {
  it('logs a call, marks it answered and moves the follow-up at once', async () => {
    const request = await save(
      buildTestPartner(),
      {
        type: 'call',
        text: ' Agreed on 20% ',
        nextStep: 'Send deck',
        status: 'HELD',
        at: now.toISOString(),
      },
      '2027-01-05',
    );

    expect(request).toMatchObject({
      createBdCall: {
        __args: {
          data: { summary: 'Agreed on 20%', partnerId: 'partner-1' },
        },
      },
      updateBdPartner: {
        __args: {
          data: {
            answeredAt: now.toISOString(),
            nextFollowUpAt: '2027-01-05',
          },
        },
      },
    });
  });

  it('does not count their own message as our answer', async () => {
    expect(
      await save(buildTestPartner(), {
        type: 'message',
        text: 'Sounds good',
        kind: 'REPLY',
        at: now.toISOString(),
      }),
    ).not.toHaveProperty('updateBdPartner');
  });

  it("keeps a merchant's follow-up on the open deal", async () => {
    const request = await save(
      buildTestMerchant({ deals: [buildTestDeal()] }),
      { type: 'note', text: 'First line\nSecond line' },
      null,
    );

    expect(request).toMatchObject({
      createNote: { __args: { data: { title: 'First line' } } },
      createNoteTarget: {
        __args: { data: { targetProspectId: 'prospect-1' } },
      },
      updateUpsellDeal: {
        __args: { id: 'deal-1', data: { nextFollowUpAt: null } },
      },
    });
    expect(request).not.toHaveProperty('updateProspect');
  });
});

describe('saveFollowUp', () => {
  it('asks for a deal when the merchant has no open one', () => {
    const { client } = buildClient();

    expect(() =>
      saveFollowUp(client, buildTestMerchant(), '2027-01-05'),
    ).toThrow(/Add a deal first/);
  });
});
