import { describe, expect, it } from 'vitest';

import {
  resolveShiftRole,
  roleMeetsAccessLevel,
} from '../resolve-shift-role.util';

const WORKSPACE_ADMIN_FLAGS = ['VIEWS', 'WORKSPACE_MEMBERS'];

describe('resolveShiftRole', () => {
  it('makes a workspace admin ADMIN even without a shiftMember row', () => {
    expect(
      resolveShiftRole({
        permissionFlags: WORKSPACE_ADMIN_FLAGS,
        member: null,
      }),
    ).toBe('ADMIN');
  });

  it('gives a workspace admin the role their active row names', () => {
    expect(
      resolveShiftRole({
        permissionFlags: WORKSPACE_ADMIN_FLAGS,
        member: { memberRole: 'CS', isActive: true },
      }),
    ).toBe('CS');
    expect(
      resolveShiftRole({
        permissionFlags: WORKSPACE_ADMIN_FLAGS,
        member: { memberRole: 'MANAGER', isActive: true },
      }),
    ).toBe('MANAGER');
  });

  it('keeps a workspace admin ADMIN when their row is inactive', () => {
    expect(
      resolveShiftRole({
        permissionFlags: WORKSPACE_ADMIN_FLAGS,
        member: { memberRole: 'CS', isActive: false },
      }),
    ).toBe('ADMIN');
  });

  it('gives null to a member whose row is inactive', () => {
    expect(
      resolveShiftRole({
        permissionFlags: [],
        member: { memberRole: 'MANAGER', isActive: false },
      }),
    ).toBeNull();
  });

  it('gives null when there is no row and no admin flag', () => {
    expect(
      resolveShiftRole({ permissionFlags: ['VIEWS'], member: null }),
    ).toBeNull();
  });

  it('gives null when permission flags are empty and there is no row', () => {
    expect(resolveShiftRole({ permissionFlags: [], member: null })).toBeNull();
  });

  it.each(['ADMIN', 'MANAGER', 'CS'] as const)(
    'returns the role of an active %s row',
    (role) => {
      expect(
        resolveShiftRole({
          permissionFlags: [],
          member: { memberRole: role, isActive: true },
        }),
      ).toBe(role);
    },
  );

  it('gives null for a role value the app does not know', () => {
    expect(
      resolveShiftRole({
        permissionFlags: [],
        member: { memberRole: 'OWNER', isActive: true },
      }),
    ).toBeNull();
  });
});

describe('roleMeetsAccessLevel', () => {
  it.each([
    ['ADMIN', 'READ', true],
    ['MANAGER', 'READ', true],
    ['CS', 'READ', true],
    ['ADMIN', 'MANAGE', true],
    ['MANAGER', 'MANAGE', true],
    ['CS', 'MANAGE', false],
    ['ADMIN', 'SETTINGS_WRITE', true],
    ['MANAGER', 'SETTINGS_WRITE', false],
    ['CS', 'SETTINGS_WRITE', false],
  ] as const)('%s at level %s is %s', (role, level, expected) => {
    expect(roleMeetsAccessLevel(role, level)).toBe(expected);
  });
});
