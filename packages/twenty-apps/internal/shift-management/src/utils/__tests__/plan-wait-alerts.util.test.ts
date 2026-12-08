import { describe, expect, it } from 'vitest';

import { SHIFT_SETTING_DEFAULTS } from '../../constants/shift-setting-defaults';
import { planWaitAlerts } from '../plan-wait-alerts.util';

const at = (time: string): string =>
  new Date(`2026-12-08T${time}:00+07:00`).toISOString();

const PENDING_WAIT = {
  id: 'wait-1',
  level: 'PENDING',
  endedAt: null,
  customerMessageAt: at('23:14'),
  isOutsideShift: false,
  ignoredAt: null,
  alertSentAt: null,
};

const plan = (waits: (typeof PENDING_WAIT)[], now: string) =>
  planWaitAlerts({
    waits,
    now: new Date(at(now)),
    settings: SHIFT_SETTING_DEFAULTS,
  });

describe('planWaitAlerts', () => {
  it('alerts once the customer has waited verySlowReplyMinutes (AC-21)', () => {
    expect(plan([PENDING_WAIT], '23:33')).toEqual([]);
    expect(plan([PENDING_WAIT], '23:34')).toEqual([
      { waitId: 'wait-1', dedupeKey: 'crisp-wait-alert:wait-1' },
    ]);
  });

  it('skips answered, outside-shift, ignored and already alerted waits', () => {
    expect(
      plan(
        [
          {
            ...PENDING_WAIT,
            id: 'answered',
            level: 'OK',
            endedAt: at('23:16'),
          },
          { ...PENDING_WAIT, id: 'outside', isOutsideShift: true },
          { ...PENDING_WAIT, id: 'ignored', ignoredAt: at('23:20') },
          { ...PENDING_WAIT, id: 'alerted', alertSentAt: at('23:34') },
        ] as (typeof PENDING_WAIT)[],
        '23:50',
      ),
    ).toEqual([]);
  });

  it('does not alert on a wait first seen more than a day after it opened', () => {
    expect(
      planWaitAlerts({
        waits: [PENDING_WAIT],
        now: new Date('2026-12-10T08:00:00+07:00'),
        settings: SHIFT_SETTING_DEFAULTS,
      }),
    ).toEqual([]);
  });
});
