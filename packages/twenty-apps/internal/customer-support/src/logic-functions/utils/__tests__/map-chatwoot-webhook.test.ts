import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import {
  mapChatwootWebhook,
  verifyChatwootSignature,
} from '../map-chatwoot-webhook.util';
import { readCrispSettings } from '../read-crisp-settings.util';

const settings = readCrispSettings({
  CRISP_WEBSITE_ID_BLOY: 'web-bloy',
  CRISP_WEBSITE_ID_MIDA: 'web-mida',
  CHATWOOT_ACCOUNT_ID_BLOY: '2',
  CHATWOOT_ACCOUNT_ID_MIDA: '3',
  CHATWOOT_INBOX_IDS_MIDA: '9, 10',
  CHATWOOT_API_TOKEN: 'token',
  CHATWOOT_WEBHOOK_SECRET: 'secret',
});

const conversation = {
  id: 41,
  inbox_id: 8,
  status: 'resolved',
  meta: { sender: { id: 516, custom_attributes: { using_bloy: true } } },
};

describe('verifyChatwootSignature', () => {
  const rawBody = '{"event":"message_created"}';
  const timestamp = '1796724919';
  const signature = `sha256=${createHmac('sha256', 'secret').update(`${timestamp}.${rawBody}`).digest('hex')}`;

  it('accepts the signature Chatwoot computes over "<timestamp>.<body>"', () => {
    expect(
      verifyChatwootSignature({
        secret: 'secret',
        timestamp,
        signature,
        rawBody,
      }),
    ).toBe(true);
  });

  it('rejects another body, a missing secret or a missing header', () => {
    expect(
      verifyChatwootSignature({
        secret: 'secret',
        timestamp,
        signature,
        rawBody: '{"event":"conversation_updated"}',
      }),
    ).toBe(false);
    expect(
      verifyChatwootSignature({ secret: '', timestamp, signature, rawBody }),
    ).toBe(false);
    expect(
      verifyChatwootSignature({
        secret: 'secret',
        timestamp: undefined,
        signature,
        rawBody,
      }),
    ).toBe(false);
  });
});

describe('mapChatwootWebhook', () => {
  it('turns a customer message into message:send on the product website', () => {
    const mapped = mapChatwootWebhook(settings, {
      event: 'message_created',
      account: { id: 2 },
      id: 900,
      content: 'Help',
      message_type: 'incoming',
      conversation,
    });

    expect(mapped?.website.websiteId).toBe('web-bloy');
    expect(mapped?.event).toBe('message:send');
    expect(mapped?.data).toMatchObject({
      session_id: 'cw_2_41',
      fingerprint: 'cw900',
      from: 'user',
    });
  });

  it('turns an agent reply into message:received', () => {
    expect(
      mapChatwootWebhook(settings, {
        event: 'message_created',
        account: { id: 2 },
        id: 901,
        content: 'Done',
        message_type: 'outgoing',
        conversation,
      })?.event,
    ).toBe('message:received');
  });

  it('skips the module bot prompts', () => {
    expect(
      mapChatwootWebhook(settings, {
        event: 'message_created',
        account: { id: 2 },
        id: 902,
        content: 'We are away',
        message_type: 'template',
        content_attributes: { bss_bridge: 'bot' },
        conversation,
      }),
    ).toBeUndefined();
  });

  it('carries a picker answer as message:updated', () => {
    expect(
      mapChatwootWebhook(settings, {
        event: 'message_updated',
        account: { id: 2 },
        id: 903,
        content: 'Solved?',
        message_type: 'outgoing',
        content_type: 'input_select',
        source_id: 'crm:77',
        content_attributes: {
          items: [{ title: 'Yes', value: 'bc:1|confirmed' }],
          submitted_values: [{ title: 'Yes', value: 'bc:1|confirmed' }],
        },
        conversation,
      }),
    ).toMatchObject({
      event: 'message:updated',
      data: {
        session_id: 'cw_2_41',
        fingerprint: '77',
        type: 'picker',
        content: {
          id: 'bc:1',
          choices: [{ value: 'confirmed', selected: true }],
        },
      },
    });
  });

  it('maps status, new chat and attribute changes to the Crisp session events', () => {
    const base = { account: { id: 2 }, ...conversation };

    expect(
      mapChatwootWebhook(settings, {
        ...base,
        event: 'conversation_status_changed',
      }),
    ).toMatchObject({
      event: 'session:set_state',
      data: { session_id: 'cw_2_41', state: 'resolved' },
    });
    expect(
      mapChatwootWebhook(settings, { ...base, event: 'conversation_created' }),
    ).toMatchObject({ event: 'session:request:initiated' });
    expect(
      mapChatwootWebhook(settings, { ...base, event: 'conversation_updated' }),
    ).toMatchObject({
      event: 'session:set_data',
      data: { data: { using_bloy: true } },
    });
  });

  it('keeps the Crisp session id of an imported chat', () => {
    expect(
      mapChatwootWebhook(settings, {
        event: 'conversation_status_changed',
        account: { id: 2 },
        ...conversation,
        additional_attributes: { crisp_session_id: 'session_abc' },
      })?.data.session_id,
    ).toBe('session_abc');
  });

  it('ignores accounts and inboxes no product is mapped to', () => {
    const delivery = {
      event: 'conversation_updated',
      ...conversation,
    };

    expect(
      mapChatwootWebhook(settings, { ...delivery, account: { id: 99 } }),
    ).toBeUndefined();
    expect(
      mapChatwootWebhook(settings, {
        ...delivery,
        account: { id: 3 },
        inbox_id: 8,
      }),
    ).toBeUndefined();
    expect(
      mapChatwootWebhook(settings, {
        ...delivery,
        account: { id: 3 },
        inbox_id: 10,
      })?.website.websiteId,
    ).toBe('web-mida');
  });
});
