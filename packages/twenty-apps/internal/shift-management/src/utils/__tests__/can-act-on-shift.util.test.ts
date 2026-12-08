import { describe, expect, it } from 'vitest';

import { canActOnShift } from '../can-act-on-shift.util';

const buildAccess = () => ({ workspaceMemberId: 'member-1' });

describe('canActOnShift', () => {
  it('lets a member act on their own shift', () => {
    expect(
      canActOnShift({ access: buildAccess(), shiftMemberId: 'member-1' }),
    ).toBe(true);
  });

  it("refuses a member on another member's shift", () => {
    expect(
      canActOnShift({ access: buildAccess(), shiftMemberId: 'member-2' }),
    ).toBe(false);
  });

  it('refuses a member on an unassigned shift', () => {
    expect(canActOnShift({ access: buildAccess(), shiftMemberId: null })).toBe(
      false,
    );
  });
});
