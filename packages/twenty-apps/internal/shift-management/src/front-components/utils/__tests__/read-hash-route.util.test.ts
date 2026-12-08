import { describe, expect, it } from 'vitest';

import { getShiftTabs } from '../../../utils/get-shift-tabs.util';
import {
  buildHashRoute,
  pickActiveTab,
  readHashRoute,
} from '../read-hash-route.util';

describe('readHashRoute', () => {
  it('reads the tab, shift and request of a deep link', () => {
    expect(
      readHashRoute('#tab=schedule&shift=shift-1&request=request-1'),
    ).toEqual({
      tab: 'schedule',
      create: null,
      shiftId: 'shift-1',
      requestId: 'request-1',
    });
  });

  it('reads a hash without its leading #', () => {
    expect(readHashRoute('tab=requests&request=request-1')).toEqual({
      tab: 'requests',
      create: null,
      shiftId: null,
      requestId: 'request-1',
    });
  });

  it('answers nulls for an empty hash', () => {
    expect(readHashRoute('')).toEqual({
      tab: null,
      create: null,
      shiftId: null,
      requestId: null,
    });
  });

  it('treats blank values as missing and ignores unknown keys', () => {
    expect(readHashRoute('#tab=&shift=%20&issue-1')).toEqual({
      tab: null,
      create: null,
      shiftId: null,
      requestId: null,
    });
  });

  it('reads the request form a My shift link opens', () => {
    expect(readHashRoute('#tab=requests&create=leave&shift=shift-1')).toEqual({
      tab: 'requests',
      create: 'leave',
      shiftId: 'shift-1',
      requestId: null,
    });
  });

  it('decodes encoded values', () => {
    expect(readHashRoute('#tab=my-shift&shift=a%2Fb').shiftId).toBe('a/b');
  });
});

describe('buildHashRoute', () => {
  it('writes the parts it is given, in deep-link order', () => {
    expect(
      buildHashRoute({ tab: 'requests', shiftId: 'shift-1', requestId: 'r-1' }),
    ).toBe('#tab=requests&shift=shift-1&request=r-1');
  });

  it('round-trips through readHashRoute', () => {
    const route = {
      tab: 'schedule',
      create: null,
      shiftId: 'a/b',
      requestId: null,
    };

    expect(readHashRoute(buildHashRoute(route))).toEqual(route);
  });

  it('puts the request form right after the tab', () => {
    expect(
      buildHashRoute({ tab: 'requests', create: 'leave', shiftId: 'shift-1' }),
    ).toBe('#tab=requests&create=leave&shift=shift-1');
  });

  it('answers an empty string when there is nothing to link', () => {
    expect(buildHashRoute({})).toBe('');
  });
});

describe('pickActiveTab', () => {
  it('keeps a tab the role has', () => {
    expect(pickActiveTab(getShiftTabs('CS'), 'requests')).toBe('requests');
  });

  it('falls back to the first tab of the role for a tab it does not have', () => {
    expect(pickActiveTab(getShiftTabs('CS'), 'settings')).toBe('my-shift');
    expect(pickActiveTab(getShiftTabs('MANAGER'), 'my-shift')).toBe('schedule');
  });

  it('falls back to the first tab when the hash names none', () => {
    expect(pickActiveTab(getShiftTabs('ADMIN'), null)).toBe('schedule');
  });

  it('answers null when there are no tabs', () => {
    expect(pickActiveTab([], 'schedule')).toBeNull();
  });
});
