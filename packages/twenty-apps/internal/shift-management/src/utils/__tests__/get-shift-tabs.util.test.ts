import { describe, expect, it } from 'vitest';

import { getShiftTabs } from '../get-shift-tabs.util';

describe('getShiftTabs', () => {
  const MANAGER_TABS = [
    'schedule',
    'attendance',
    'crisp',
    'requests',
    'reviews',
    'timesheet',
    'bonus',
    'settings',
  ];

  it('gives a manager the management tabs, settings last', () => {
    expect(getShiftTabs('MANAGER')).toEqual(MANAGER_TABS);
  });

  it('gives an admin the same tabs as a manager', () => {
    expect(getShiftTabs('ADMIN')).toEqual(MANAGER_TABS);
  });

  it('gives a CS the member tabs, attendance to read, their own timesheet and bonus last, and no settings', () => {
    expect(getShiftTabs('CS')).toEqual([
      'my-shift',
      'register',
      'team-schedule',
      'attendance',
      'crisp',
      'reviews',
      'requests',
      'timesheet',
      'bonus',
    ]);
  });

  it('returns a fresh array so a caller cannot change the next answer', () => {
    getShiftTabs('CS').push('settings');

    expect(getShiftTabs('CS')).not.toContain('settings');
  });
});
