import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SHIFT_SETTING_DEFAULTS } from '../../../constants/shift-setting-defaults';
import { type ApiClient } from '../../../types/api-client';
import { type CrispMessageRow } from '../../../types/crisp-message-row';
import { type CrispResponseWaitRow } from '../../../types/crisp-response-wait-row';
import { notify } from '../notify.util';
import { requestCrispPage } from '../request-crisp-page.util';
import { sendWaitAlerts } from '../send-wait-alerts.util';
import { createCrispPageFake } from './crisp-rest-fake';
import { createLiveAppClient } from './live-api-client';

vi.mock('../notify.util', () => ({ notify: vi.fn(async () => []) }));
vi.mock('../request-crisp-page.util', () => ({ requestCrispPage: vi.fn() }));

const at = (time: string): string =>
  new Date(`2026-12-08T${time}:00+07:00`).toISOString();

const PENDING_WAIT: CrispResponseWaitRow = {
  id: 'wait-1',
  name: null,
  crispConversationId: 'conversation-1',
  sessionId: 'session_1',
  websiteId: 'website-1',
  appName: 'MIDA',
  shopDomain: 'blue-kettle.myshopify.com',
  customerMessageAt: at('23:14'),
  endedAt: null,
  endedBy: null,
  waitMinutes: null,
  level: 'PENDING',
  memberIds: ['cs-toi'],
  shiftIds: ['shift-toi'],
  isOutsideShift: false,
  alertSentAt: null,
  ignoredById: null,
  ignoreReason: null,
  ignoredAt: null,
};

const message = (
  sender: 'USER' | 'OPERATOR',
  time: string,
  overrides: Partial<CrispMessageRow> = {},
): CrispMessageRow => ({
  id: `${sender}-${time}`,
  conversationId: 'conversation-1',
  sender,
  messageType: 'text',
  text: 'Hello',
  content: null,
  isAutomated: false,
  sentAt: at(time),
  createdAt: at(time),
  ...overrides,
});

let messages: CrispMessageRow[];
const mutations: { name: string; args: Record<string, unknown> }[] = [];

const client: ApiClient = createLiveAppClient({
  query: async (request) => {
    const [name] = Object.keys(request);

    return {
      [name]: {
        edges: (name === 'crispResponseWaits' ? [PENDING_WAIT] : []).map(
          (node) => ({ node }),
        ),
      },
    };
  },
  mutation: async (request) => {
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args: Record<string, unknown> },
    ];

    mutations.push({ name, args: definition.__args });

    return { [name]: { id: 'written' } };
  },
});

const send = () =>
  sendWaitAlerts({
    client,
    now: new Date(at('23:34')),
    settings: SHIFT_SETTING_DEFAULTS,
  });

beforeEach(() => {
  mutations.length = 0;
  vi.mocked(notify).mockClear();
  vi.mocked(requestCrispPage).mockImplementation(
    createCrispPageFake(() => ({ crispMessages: messages })),
  );
});

describe('sendWaitAlerts', () => {
  it('alerts the shift CS and the managers once nobody answered (AC-21)', async () => {
    messages = [
      message('USER', '23:14'),
      message('OPERATOR', '23:20', { messageType: 'note' }),
      message('OPERATOR', '23:21', { isAutomated: true }),
    ];

    expect(await send()).toBe(1);
    expect(vi.mocked(notify).mock.calls.map(([, input]) => input)).toEqual([
      expect.objectContaining({
        recipients: ['cs-toi'],
        dedupeKey: 'crisp-wait-alert:wait-1',
      }),
      expect.objectContaining({
        recipients: 'MANAGERS',
        dedupeKey: 'crisp-wait-alert:wait-1',
      }),
    ]);
    expect(mutations).toEqual([
      {
        name: 'updateCrispResponseWait',
        args: { id: 'wait-1', data: { alertSentAt: at('23:34') } },
      },
    ]);
  });

  it('stays silent when a reply at minute 17 is not synced yet', async () => {
    messages = [message('USER', '23:14'), message('OPERATOR', '23:31')];

    expect(await send()).toBe(0);
    expect(notify).not.toHaveBeenCalled();
    // The row is left for the sync to close.
    expect(mutations).toEqual([]);
  });

  it('stays silent when the conversation was resolved meanwhile', async () => {
    messages = [
      message('USER', '23:14'),
      message('OPERATOR', '23:30', {
        messageType: 'event',
        text: 'state:resolved',
      }),
    ];

    expect(await send()).toBe(0);
    expect(notify).not.toHaveBeenCalled();
  });
});
