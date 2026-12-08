import { describe, expect, it } from 'vitest';

import { buildNotificationMessage } from '../build-notification-message.util';

const build = (
  overrides: Partial<Parameters<typeof buildNotificationMessage>[0]> = {},
) =>
  buildNotificationMessage({
    title: 'Shift cancelled',
    body: 'Lan cancelled the Tối shift on 12/12.',
    link: '#tab=schedule&shift=shift-1',
    crmBaseUrl: 'https://crm.example.com',
    pagePath: '',
    ...overrides,
  });

describe('buildNotificationMessage', () => {
  it('puts the title in bold, then the body, then the link', () => {
    expect(build()).toBe(
      [
        '**Shift cancelled**',
        'Lan cancelled the Tối shift on 12/12.',
        'https://crm.example.com#tab=schedule&shift=shift-1',
      ].join('\n'),
    );
  });

  it('joins base URL, page path and hash link, ignoring a trailing slash on the base', () => {
    expect(
      build({
        crmBaseUrl: 'https://crm.example.com/',
        pagePath: '/objects/shifts',
      }),
    ).toContain(
      'https://crm.example.com/objects/shifts#tab=schedule&shift=shift-1',
    );
  });

  it('leaves the link out while the CRM URL is not configured', () => {
    expect(build({ crmBaseUrl: '' })).toBe(
      '**Shift cancelled**\nLan cancelled the Tối shift on 12/12.',
    );
  });

  it('leaves the link out when the notification has none', () => {
    expect(build({ link: null })).not.toContain('https://');
  });

  it('skips a missing title or body', () => {
    expect(build({ title: null, link: null })).toBe(
      'Lan cancelled the Tối shift on 12/12.',
    );
    expect(build({ body: null, link: null })).toBe('**Shift cancelled**');
  });
});
