import { describe, expect, it } from 'vitest';

import {
  buildChatwootSessionData,
  buildChatwootSessionId,
  type ChatwootConversation,
  toCrispConversation,
  toCrispMessages,
} from '../chatwoot-api.util';
import { mapCrispMessage } from '../map-crisp-message.util';

const website = {
  appName: 'BLOY',
  websiteId: 'web-bloy',
  chatwoot: { accountId: 2, inboxIds: [] },
};

describe('buildChatwootSessionId', () => {
  it('keeps the Crisp session id of an imported chat', () => {
    expect(
      buildChatwootSessionId(2, {
        id: 41,
        additional_attributes: { crisp_session_id: 'session_abc' },
      }),
    ).toBe('session_abc');
  });

  it('names a new chat by account and display id', () => {
    expect(buildChatwootSessionId(2, { id: 41 })).toBe('cw_2_41');
  });
});

describe('toCrispMessages', () => {
  it('reads a web hook message (type names, ISO time) as a customer message', () => {
    const [message] = toCrispMessages(
      {
        id: 900,
        content: 'Points are not awarded',
        message_type: 'incoming',
        created_at: '2026-12-08 10:15:19 UTC',
        sender: { id: 7, name: 'demo-store.myshopify.com' },
      },
      'cw_2_41',
      'web-bloy',
    );

    expect(message).toMatchObject({
      session_id: 'cw_2_41',
      from: 'user',
      type: 'text',
      content: 'Points are not awarded',
      fingerprint: 'cw900',
      timestamp: Date.parse('2026-12-08T10:15:19Z'),
      user: { nickname: 'demo-store.myshopify.com', user_id: '7' },
    });
  });

  it('reads a REST message (enum value, unix time) from an agent', () => {
    const [message] = toCrispMessages(
      {
        id: 901,
        content: 'Fixed, please check',
        message_type: 1,
        created_at: 1796724919,
        sender: { id: 3, name: 'Lan', available_name: 'Lan CS' },
      },
      'cw_2_41',
      'web-bloy',
    );

    expect(message).toMatchObject({
      from: 'operator',
      timestamp: 1796724919000,
      user: { nickname: 'Lan CS' },
      automated: false,
    });
  });

  it('keeps the Crisp fingerprint of an imported message, so its record id does not change', () => {
    const [message] = toCrispMessages(
      {
        id: 902,
        content: 'old chat',
        message_type: 0,
        created_at: 1700000000,
        source_id: 'crisp:session_abc:1699999999123',
      },
      'session_abc',
      'web-bloy',
    );

    expect(message.fingerprint).toBe('1699999999123');
  });

  it('gives a CRM reply back the fingerprint the CRM stored it under', () => {
    const [message] = toCrispMessages(
      {
        id: 903,
        content: 'Reply from the CRM',
        message_type: 1,
        source_id: 'crm:1796724919000123',
      },
      'cw_2_41',
      'web-bloy',
    );

    expect(message.fingerprint).toBe('1796724919000123');
  });

  it('drops the support-chat module prompts and activity rows, which Crisp never stored', () => {
    expect(
      toCrispMessages(
        {
          id: 904,
          content: 'We are away',
          message_type: 3,
          content_attributes: { bss_bridge: 'bot' },
        },
        'cw_2_41',
        'web-bloy',
      ),
    ).toEqual([]);
    expect(
      toCrispMessages(
        { id: 905, content: 'Resolved by Lan', message_type: 2 },
        'cw_2_41',
        'web-bloy',
      ),
    ).toEqual([]);
  });

  it('marks other template messages automated and private notes as notes', () => {
    const [template] = toCrispMessages(
      { id: 906, content: 'Rate us', message_type: 'template' },
      'cw_2_41',
      'web-bloy',
    );
    const [note] = toCrispMessages(
      { id: 907, content: 'store password: x', message_type: 1, private: true },
      'cw_2_41',
      'web-bloy',
    );

    expect(template).toMatchObject({ from: 'operator', automated: true });
    expect(note).toMatchObject({ type: 'note', from: 'operator' });
  });

  it('splits a text with files into the Crisp text and file messages', () => {
    const messages = toCrispMessages(
      {
        id: 908,
        content: 'See screenshot',
        message_type: 0,
        attachments: [
          {
            file_type: 'image',
            data_url: 'https://chat.example/rails/shot.png',
          },
        ],
      },
      'cw_2_41',
      'web-bloy',
    );

    expect(
      messages.map((message) => [message.type, message.fingerprint]),
    ).toEqual([
      ['text', 'cw908'],
      ['file', 'cw908_a0'],
    ]);
    expect(messages[1].content).toMatchObject({
      name: 'shot.png',
      url: 'https://chat.example/rails/shot.png',
    });
  });

  it('rebuilds the BC confirm picker, with the answer the customer picked', () => {
    const [picker] = toCrispMessages(
      {
        id: 909,
        content: 'Did this solve your issue?',
        message_type: 1,
        content_type: 'input_select',
        content_attributes: {
          items: [
            { title: 'Yes, solved', value: 'bc-confirm:issue-1|confirmed' },
            { title: 'Not yet', value: 'bc-confirm:issue-1|declined' },
          ],
          submitted_values: [
            { title: 'Not yet', value: 'bc-confirm:issue-1|declined' },
          ],
        },
        source_id: 'crm:123',
      },
      'cw_2_41',
      'web-bloy',
    );

    expect(picker).toMatchObject({
      type: 'picker',
      fingerprint: '123',
      content: {
        id: 'bc-confirm:issue-1',
        text: 'Did this solve your issue?',
        choices: [
          { value: 'confirmed', label: 'Yes, solved', selected: false },
          { value: 'declined', label: 'Not yet', selected: true },
        ],
      },
    });
    expect(
      mapCrispMessage({
        payload: picker,
        websiteId: 'web-bloy',
        sessionId: 'cw_2_41',
        conversationId: 'conversation-1',
      })?.text,
    ).toBe('Did this solve your issue? → Not yet');
  });
});

describe('buildChatwootSessionData', () => {
  it('restores imported Crisp keys, lets the live app keys win and adds the shop identifier', () => {
    expect(
      buildChatwootSessionData({
        custom_attributes: { crm_bloy_plan: 'growth' },
        meta: {
          sender: {
            identifier: 'demo-store.myshopify.com',
            custom_attributes: {
              crisp_using_bloy: true,
              crisp_bloy_app_plan: 'free',
              bloy_app_plan: 'launch',
              nested: { ignored: true },
            },
          },
        },
      }),
    ).toEqual({
      using_bloy: true,
      bloy_app_plan: 'launch',
      crm_bloy_plan: 'growth',
      contact_identifier: 'demo-store.myshopify.com',
    });
  });
});

describe('toCrispConversation', () => {
  const conversation: ChatwootConversation = {
    id: 41,
    inbox_id: 8,
    status: 'open',
    created_at: 1796720345,
    last_activity_at: 1796724919,
    waiting_since: 1796724900,
    labels: ['bloy-bug'],
    meta: {
      sender: {
        id: 516,
        name: 'Demo store',
        email: 'owner@demo.example',
        identifier: 'demo-store.myshopify.com',
        custom_attributes: { using_bloy: true },
      },
    },
    messages: [
      { id: 910, content: 'Hello?', message_type: 0, created_at: 1796724919 },
    ],
  };

  it('fills the Crisp fields the sync and record builder read', () => {
    expect(toCrispConversation(conversation, website)).toEqual({
      session_id: 'cw_2_41',
      website_id: 'web-bloy',
      state: 'unresolved',
      created_at: 1796720345000,
      updated_at: 1796724919000,
      waiting_since: 1796724900000,
      preview_message: {
        type: 'text',
        from: 'user',
        excerpt: 'Hello?',
        fingerprint: 'cw910',
      },
      meta: {
        nickname: 'Demo store',
        email: 'owner@demo.example',
        phone: undefined,
        segments: ['bloy-bug'],
        data: {
          using_bloy: true,
          contact_identifier: 'demo-store.myshopify.com',
        },
      },
    });
  });

  it('maps every Chatwoot status to a Crisp state', () => {
    const states = ['open', 'pending', 'snoozed', 'resolved'].map(
      (status) =>
        toCrispConversation({ ...conversation, status }, website).state,
    );

    expect(states).toEqual(['unresolved', 'pending', 'unresolved', 'resolved']);
  });
});
